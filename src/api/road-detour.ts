import { z } from 'zod'
import type { Coordinates, RoadDetour, RouteOption } from '../types/domain'
import { haversineKm, isPlausibleCoordinate } from '../utils/distance'
import { indexLine, samplePoints, type LngLat } from '../utils/route-geometry'
import { requestDeadline } from './deadline'

const BASE = 'https://routing.openstreetmap.de/routed-car/route/v1/driving'
const COORDINATE_BUFFER_KM = 0.35
const CONTROL_SPAN_KM = 3
const RAD = Math.PI / 180
const coord = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])
const routeSchema = z.object({
  code: z.literal('Ok'),
  waypoints: z.array(z.object({ distance: z.number().nonnegative() })),
  routes: z.array(z.object({
    distance: z.number().positive(),
    duration: z.number().positive(),
    geometry: z.object({ coordinates: z.array(coord).min(2) }),
  })).min(1),
})
type Routed = z.infer<typeof routeSchema>['routes'][number]

interface LocalPlan {
  before: LngLat
  stop: LngLat
  after: LngLat
  bearings: [number, number]
  spanKm: number
  line: ReturnType<typeof indexLine>
}

type CheckResult = { status: 'ok'; value: RoadDetour } | { status: 'uncertain' | 'unavailable' }

const point = ([longitude, latitude]: LngLat): Coordinates => ({ latitude, longitude })

function bearing(a: LngLat, b: LngLat): number {
  const phi = a[1] * RAD
  const psi = b[1] * RAD
  const d = (b[0] - a[0]) * RAD
  const y = Math.sin(d) * Math.cos(psi)
  const x = Math.cos(phi) * Math.sin(psi) - Math.sin(phi) * Math.cos(psi) * Math.cos(d)
  return (Math.round(Math.atan2(y, x) / RAD) + 360) % 360
}

/** Only sends the public station and two nearby points, never trip endpoints. */
export function localDetourPlan(route: RouteOption, station: Coordinates, tripEndpoints: readonly Coordinates[]): LocalPlan | null {
  const first = route.line[0]
  const last = route.line.at(-1)
  if (!first || !last || !isPlausibleCoordinate(station.latitude, station.longitude)) return null
  const line = indexLine(route.line)
  const { routeKm, offRouteKm } = line.locate(station)
  if (offRouteKm > 3) return null
  const start = Math.max(COORDINATE_BUFFER_KM + 0.02, routeKm - CONTROL_SPAN_KM)
  const finish = Math.min(line.lengthKm - COORDINATE_BUFFER_KM - 0.02, routeKm + CONTROL_SPAN_KM)
  const before = line.atKm(start)
  const after = line.atKm(finish)
  const beforeHeading = line.atKm(start + 0.1)
  const afterHeading = line.atKm(finish - 0.1)
  const stop = [station.longitude, station.latitude] as LngLat
  if (!before || !after || !beforeHeading || !afterHeading || routeKm - start < 0.3 || finish - routeKm < 0.3) return null
  const protectedPoints = [...tripEndpoints, point(first), point(last)]
  if ([before, stop, after].some((target) =>
    protectedPoints.some((protectedPoint) => haversineKm(point(target), protectedPoint) <= COORDINATE_BUFFER_KM))) return null
  return { before, after, stop, bearings: [bearing(before, beforeHeading), bearing(afterHeading, after)], spanKm: finish - start, line }
}

const RATE_MS = 1100
let nextRequestAt = 0
let blockedUntil = 0

async function requestLine(points: LngLat[], bearings: [number, number], signal: AbortSignal): Promise<Routed | null> {
  if (signal.aborted || Date.now() < blockedUntil) return null
  const now = Date.now()
  const at = Math.max(now, nextRequestAt)
  nextRequestAt = at + RATE_MS
  if (at > now) await new Promise<void>((resolve) => setTimeout(resolve, at - now))
  if (signal.aborted || Date.now() < blockedUntil) return null
  const coordinates = points.map(([lng, lat]) => `${lng.toFixed(5)},${lat.toFixed(5)}`).join(';')
  const heading = bearings.map((degrees) => `${degrees},45`)
  const params = new URLSearchParams({
    overview: 'full', geometries: 'geojson', steps: 'false', alternatives: 'false',
    continue_straight: 'true', radiuses: points.length === 2 ? '45;45' : '45;35;45',
    bearings: heading.join(points.length === 2 ? ';' : ';;'),
  })
  const deadline = requestDeadline(7000, signal)
  try {
    const response = await fetch(`${BASE}/${coordinates}?${params}`, {
      signal: deadline.signal,
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'strict-origin',
    })
    if (response.status === 429) {
      const after = response.headers.get('Retry-After')
      const delay = after && /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after ?? '') - Date.now()
      blockedUntil = Date.now() + Math.max(1000, Number.isFinite(delay) ? delay : 30_000)
    }
    if (!response.ok) return null
    const parsed = routeSchema.safeParse(await response.json())
    if (!parsed.success || parsed.data.waypoints.length !== points.length) return null
    if (parsed.data.waypoints.some((waypoint, index) => waypoint.distance > (points.length === 3 && index === 1 ? 35 : 45))) return null
    return parsed.data.routes[0] ?? null
  } catch {
    return null
  } finally {
    deadline.dispose()
  }
}

export function matchesChosenRoute(plan: LocalPlan, baseline: Routed): boolean {
  if (Math.abs(baseline.distance / 1000 - plan.spanKm) > Math.max(0.25, plan.spanKm * 0.10)) return false
  let lastKm = -1
  for (const p of samplePoints(baseline.geometry.coordinates, 0.15)) {
    const nearest = plan.line.locate(p)
    if (nearest.offRouteKm > 0.09 || nearest.routeKm + 0.075 < lastKm) return false
    lastKm = nearest.routeKm
  }
  return true
}

export function compareLegs(baseline: Routed, via: Routed, stop: LngLat): RoadDetour | null {
  if (via.distance < baseline.distance - 100 || via.duration < baseline.duration - 45) return null
  const from = baseline.geometry.coordinates[0]
  const to = baseline.geometry.coordinates.at(-1)
  const viaFrom = via.geometry.coordinates[0]
  const viaTo = via.geometry.coordinates.at(-1)
  if (!from || !to || !viaFrom || !viaTo ||
    haversineKm(point(from), point(viaFrom)) > 0.06 || haversineKm(point(to), point(viaTo)) > 0.06) return null
  // An indistinguishable trace can be a waypoint snapped onto the main carriageway, not a proven entrance.
  const baselineLine = indexLine(baseline.geometry.coordinates)
  const station = point(stop)
  if (indexLine(via.geometry.coordinates).locate(station).offRouteKm > 0.04) return null
  const different = samplePoints(via.geometry.coordinates, 0.025)
    .some((p) => haversineKm(p, station) <= 0.20 && baselineLine.locate(p).offRouteKm >= 0.02)
  if (!different) return null
  return {
    extraKm: Math.max(0, via.distance - baseline.distance) / 1000,
    extraMinutes: Math.max(0, via.duration - baseline.duration) / 60,
  }
}

/** Call exclusively from the affirmative consent action for the current stop. */
export async function estimateRoadDetour(plan: LocalPlan, signal: AbortSignal): Promise<CheckResult> {
  const baseline = await requestLine([plan.before, plan.after], plan.bearings, signal)
  if (!baseline) return { status: 'unavailable' }
  if (!matchesChosenRoute(plan, baseline)) return { status: 'uncertain' }
  const via = await requestLine([plan.before, plan.stop, plan.after], plan.bearings, signal)
  if (!via) return { status: 'unavailable' }
  const value = compareLegs(baseline, via, plan.stop)
  return value ? { status: 'ok', value } : { status: 'uncertain' }
}

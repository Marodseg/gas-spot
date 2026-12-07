import type { Coordinates, RouteOption } from '../types/domain'
import type { RankedStation } from './ranking'
import { indexLine } from './route-geometry'

const INACCURACY_MARGIN_KM = 0.035
const MAX_POSITION_SPREAD_KM = 0.25
const MAX_STATION_SPREAD_KM = 0.35
export const ROAD_FIX_LIFETIME_MS = 60_000

export function matchRouteProgress(point: Coordinates, accuracyMetres: number, routes: readonly RouteOption[], selected: number) {
  const route = routes[selected]
  if (!route) return { kind: 'off-route' } as const
  const tolerance = accuracyMetres / 1000 + INACCURACY_MARGIN_KM
  const line = indexLine(route.line)
  const { routeKm, offRouteKm } = line.locate(point)
  if (offRouteKm > tolerance) return { kind: 'off-route' } as const
  const { firstKm, lastKm } = line.projectionExtent(point, tolerance)
  if (lastKm - firstKm > MAX_POSITION_SPREAD_KM) return { kind: 'ambiguous' } as const
  const overlaps = routes.some((option, index) =>
    selected !== index && indexLine(option.line).locate(point).offRouteKm <= tolerance,
  )
  return { kind: 'match', routeKm, afterKm: Math.max(lastKm, routeKm + tolerance), overlaps } as const
}

export function upcomingStops(items: readonly RankedStation[], route: RouteOption, progress: { routeKm: number; afterKm: number }) {
  const line = indexLine(route.line)
  const candidates = items
    .flatMap((item) => {
      const { station } = item
      if (station.routeKm === undefined || !Number.isFinite(station.routeKm) || station.routeKm <= progress.afterKm) return []
      return [{ item, aheadKm: station.routeKm - progress.routeKm }]
    })
    .sort((a, b) => a.aheadKm - b.aheadKm || a.item.station.id - b.item.station.id)
  const next: typeof candidates = []
  for (const candidate of candidates) {
    const { station } = candidate.item
    // A crossing or a repeated section can share the closest point on the map.
    // Skip a stop when plausible passes disagree on the route kilometre.
    const extent = line.projectionExtent(station, station.distanceKm + INACCURACY_MARGIN_KM)
    if (extent.lastKm - extent.firstKm <= MAX_STATION_SPREAD_KM && extent.firstKm > progress.afterKm) {
      next.push(candidate)
      if (next.length === 3) break
    }
  }
  return next
}

export function formatAhead(km: number): string {
  return km < 1 ? 'A menos de 1 km' : `A unos ${new Intl.NumberFormat('es-ES').format(Math.round(km))} km`
}

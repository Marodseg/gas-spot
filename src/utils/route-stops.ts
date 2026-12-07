import type { RoadDetour } from '../types/domain'
import { formatDistance, formatDuration } from './format'

/** These are corridor widths, not kilometres to drive. */
export const ROUTE_RANGES = [0.15, 1, 3] as const
export const DEFAULT_ROUTE_RANGE = ROUTE_RANGES[0]
export const MAX_ROUTE_RANGE = ROUTE_RANGES[2]
export type RouteRange = (typeof ROUTE_RANGES)[number] | 'checked-short'
export const SHORT_ROAD_KM = 0.5
export const SHORT_ROAD_MINUTES = 2

export function routeRangeLabel(km: RouteRange): string {
  if (km === 'checked-short') return 'Desvío corto calculado'
  return km === DEFAULT_ROUTE_RANGE ? 'Junto al trazado' : `Hasta ${km} km del trazado`
}

export function routeProximityLabel(km: number): string {
  return km < 0.01 ? 'Junto al trazado' : `${formatDistance(km)} del trazado`
}

export function isShortRoadDetour(value?: RoadDetour): boolean {
  return !!value && value.extraKm <= SHORT_ROAD_KM && value.extraMinutes <= SHORT_ROAD_MINUTES
}

export function formatRoadDetour(value: RoadDetour): string {
  const distance = value.extraKm < 0.1 ? 'Menos de 100 m' : formatDistance(value.extraKm)
  const duration = value.extraMinutes < 1 ? 'menos de 1 min' : formatDuration(value.extraMinutes)
  return `${distance} y ${duration} extra`
}

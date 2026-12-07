import { formatDistance } from './format'

/** These are corridor widths, not kilometres to drive. */
export const ROUTE_RANGES = [0.15, 1, 3] as const
export const DEFAULT_ROUTE_RANGE = ROUTE_RANGES[0]
export const MAX_ROUTE_RANGE = ROUTE_RANGES[2]
export type RouteRange = (typeof ROUTE_RANGES)[number]

export function routeRangeLabel(km: RouteRange): string {
  return km === DEFAULT_ROUTE_RANGE ? 'Junto al trazado' : `Hasta ${km} km del trazado`
}

export function routeProximityLabel(km: number): string {
  return km < 0.01 ? 'Junto al trazado' : `${formatDistance(km)} del trazado`
}

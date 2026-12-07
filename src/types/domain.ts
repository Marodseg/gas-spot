import type { FuelField } from '../config/fuels'

export interface Coordinates {
  latitude: number
  longitude: number
}

export type PlaceSource = 'geolocation' | 'search' | 'map'

export interface Place extends Coordinates {
  label: string
  source: PlaceSource
}

export type SaleType = 'public' | 'restricted' | 'unknown'
export type RoadMargin = 'right' | 'left' | 'none' | 'unknown'

export interface RoadDetour {
  extraKm: number
  extraMinutes: number
}

export interface Station extends Coordinates {
  id: number
  name: string
  brand: string
  address: string
  locality: string
  municipality: string
  province: string
  postalCode: string
  /** Nearby distance or straight-line distance from the chosen route. */
  distanceKm: number
  schedule: string | null
  saleType: SaleType
  margin: RoadMargin
  municipalityId: number | null
  updatedAt: string | null
  prices: Partial<Record<FuelField, number>>
  services: string | null
  /** Route mode only: kilometre of the route closest to the station. */
  routeKm?: number
  roadDetour?: RoadDetour
}

export type SortMode = 'recommended' | 'price' | 'distance' | 'route_offset'
export type SearchMode = 'nearby' | 'route'

/** One driving alternative between two places, as returned by Precioil. */
export interface RouteOption {
  id: string
  distanceKm: number
  durationMinutes: number
  viaRoads: string[]
  /** Simplified geometry, [longitude, latitude] pairs. */
  line: [number, number][]
}
export type ThemePreference = 'light' | 'dark' | 'system'
export type Panel = 'browse' | 'detail' | 'compare' | 'settings'
export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

export type AppErrorCode =
  | 'unauthorized'
  | 'not_found'
  | 'rate_limit'
  | 'timeout'
  | 'network'
  | 'invalid_response'
  | 'server'
  | 'geolocation_denied'
  | 'geolocation_unavailable'
  | 'geolocation_timeout'

export interface AppError {
  code: AppErrorCode
  title: string
  message: string
  /** Technical detail (HTTP status, API message) shown only behind "Detalles técnicos". */
  detail: string | null
}

export interface Province {
  id: number
  name: string
}

export interface ProvinceAverage {
  provinceId: number
  fuelName: string
  price: number
  calculatedAt: string | null
}

export interface HistoryPoint {
  id: number
  stationId: number
  fuelId: number
  price: number
  timestamp: string
}

export interface HistorySeriesPoint {
  date: string
  price: number | null
}

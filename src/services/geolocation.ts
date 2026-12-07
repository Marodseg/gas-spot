import type { Place } from '../types/domain'
import { isPlausibleCoordinate } from '../utils/distance'
import { appError } from '../utils/messages'

const PERMISSION_DENIED = 1
const POSITION_UNAVAILABLE = 2
const TIMED_OUT = 3
const MAX_ACCURACY_METRES = 3000

export async function geolocationPermission(): Promise<PermissionState | 'unknown'> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) return 'unknown'
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' })
    return status.state
  } catch {
    return 'unknown'
  }
}

export async function locate(signal?: AbortSignal): Promise<Place> {
  const geo = typeof navigator === 'undefined' ? undefined : navigator.geolocation
  if (!geo) throw appError('geolocation_unavailable')
  for (const options of [
    { enableHighAccuracy: false, timeout: 4500, maximumAge: 60_000 },
    { enableHighAccuracy: true, timeout: 6500, maximumAge: 0 },
  ]) {
    try {
      const { latitude, longitude, accuracy } = (await position(geo, options, signal)).coords
      if (!Number.isFinite(accuracy) || accuracy > MAX_ACCURACY_METRES || !isPlausibleCoordinate(latitude, longitude)) {
        throw appError('geolocation_unavailable', 'La ubicación recibida es demasiado imprecisa para esta búsqueda.')
      }
      return { label: 'Tu ubicación', latitude, longitude, source: 'geolocation' }
    } catch (error) {
      if (signal?.aborted) throw error
      const code = error && typeof error === 'object' && 'code' in error ? error.code : null
      if (code === PERMISSION_DENIED) throw appError('geolocation_denied')
      if (options.enableHighAccuracy) {
        if (code === 'geolocation_unavailable') throw error
        throw appError(code === TIMED_OUT ? 'geolocation_timeout' : 'geolocation_unavailable')
      }
    }
  }
  throw appError('geolocation_unavailable')
}

function position(geo: Geolocation, options: PositionOptions, signal?: AbortSignal): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason)
      return
    }
    const cleanup = () => signal?.removeEventListener('abort', cancel)
    const cancel = () => { cleanup(); reject(signal?.reason) }
    signal?.addEventListener('abort', cancel, { once: true })
    try {
      geo.getCurrentPosition(
        (result) => { cleanup(); resolve(result) },
        (error) => { cleanup(); reject(error) },
        options,
      )
    } catch (error) {
      cleanup()
      reject(error)
    }
  })
}

export const MAX_ROAD_ACCURACY_METRES = 100

/** One fresh fix, retrying once after a transient browser error. No background watch. */
export async function locateOnRoad(signal: AbortSignal) {
  const geo = typeof navigator === 'undefined' ? undefined : navigator.geolocation
  if (!geo) return { kind: 'unavailable' } as const
  for (const timeout of [7_000, 10_000]) {
    try {
      const fix = await position(geo, { enableHighAccuracy: true, timeout, maximumAge: 0 }, signal)
      const { latitude, longitude, accuracy } = fix.coords
      if (!isPlausibleCoordinate(latitude, longitude) || !Number.isFinite(accuracy) || accuracy < 0 ||
        !Number.isFinite(fix.timestamp) || Math.abs(Date.now() - fix.timestamp) > 15_000) {
        return { kind: 'unavailable' } as const
      }
      if (accuracy > MAX_ROAD_ACCURACY_METRES) return { kind: 'imprecise' } as const
      return { kind: 'fix', point: { latitude, longitude }, accuracy, timestamp: fix.timestamp } as const
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : null
      if (code === PERMISSION_DENIED) return { kind: 'denied' } as const
      if (!signal.aborted && timeout === 7_000 && (code === TIMED_OUT || code === POSITION_UNAVAILABLE)) continue
      return { kind: code === TIMED_OUT ? 'timeout' : 'unavailable' } as const
    }
  }
  return { kind: 'unavailable' } as const
}

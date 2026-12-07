import { afterEach, describe, expect, it, vi } from 'vitest'
import { choosePlace, requestLocation } from '../features/search/choose-place'
import { usePreferences } from '../stores/preferences'
import { useSession } from '../stores/session'
import { locate } from './geolocation'

const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation')
function mockGeo() {
  const request = vi.fn<Geolocation['getCurrentPosition']>()
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: request } })
  return request
}
const pos = { coords: { latitude: 37.7027, longitude: -2.9351, accuracy: 18 } } as GeolocationPosition

afterEach(() => {
  if (original) Object.defineProperty(navigator, 'geolocation', original)
  else Reflect.deleteProperty(navigator, 'geolocation')
  useSession.setState(useSession.getInitialState(), true)
  usePreferences.setState(usePreferences.getInitialState(), true)
})

describe('locate', () => {
  it('vuelve a intentar una ubicación no disponible y usa el segundo resultado', async () => {
    const request = mockGeo()
      .mockImplementationOnce((_success, failure) => failure?.({ code: 2 } as GeolocationPositionError))
      .mockImplementationOnce((success) => success(pos))
    await expect(locate()).resolves.toMatchObject({ latitude: 37.7027, source: 'geolocation' })
    expect(request).toHaveBeenNthCalledWith(2, expect.any(Function), expect.any(Function),
      expect.objectContaining({ enableHighAccuracy: true, maximumAge: 0 }))
  })

  it('no vuelve a pedir permiso después de una denegación', async () => {
    const request = mockGeo().mockImplementation((_success, failure) => failure?.({ code: 1 } as GeolocationPositionError))
    await expect(locate()).rejects.toMatchObject({ code: 'geolocation_denied' })
    expect(request).toHaveBeenCalledOnce()
  })

  it('no cambia el municipio cuando llega tarde la ubicación', async () => {
    let finish: PositionCallback | undefined
    mockGeo().mockImplementation((success) => { finish = success })
    const pending = requestLocation()
    choosePlace({ label: 'Granada', latitude: 37.17, longitude: -3.60, source: 'search' })
    finish?.(pos)
    await pending
    expect(useSession.getState().origin?.label).toBe('Granada')
    expect(useSession.getState().locating).toBe(false)
  })
})

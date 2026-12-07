import { afterEach, describe, expect, it, vi } from 'vitest'
import { choosePlace, requestLocation } from '../features/search/choose-place'
import { usePreferences } from '../stores/preferences'
import { useSession } from '../stores/session'
import { locate, locateOnRoad } from './geolocation'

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

describe('ubicación del copiloto', () => {
  it('pide una única posición fresca y conserva solo los datos necesarios para ubicarla', async () => {
    const now = Date.now()
    const request = mockGeo().mockImplementation((success) => success({ ...pos, timestamp: now }))
    await expect(locateOnRoad(new AbortController().signal)).resolves.toEqual({
      kind: 'fix', point: { latitude: 37.7027, longitude: -2.9351 }, accuracy: 18, timestamp: now,
    })
    expect(request).toHaveBeenCalledOnce()
    expect(request.mock.calls[0]?.[2]).toMatchObject({ enableHighAccuracy: true, maximumAge: 0 })
  })

  it('no acepta una ubicación aproximada ni una posición vieja', async () => {
    mockGeo()
      .mockImplementationOnce((success) => success({ ...pos, coords: { ...pos.coords, accuracy: 450 }, timestamp: Date.now() }))
      .mockImplementationOnce((success) => success({ ...pos, timestamp: Date.now() - 60_000 }))
    const { signal } = new AbortController()
    await expect(locateOnRoad(signal)).resolves.toEqual({ kind: 'imprecise' })
    await expect(locateOnRoad(signal)).resolves.toEqual({ kind: 'unavailable' })
  })
})

it('recupera un fallo transitorio del GPS de carretera sin usar posiciones guardadas', async () => {
  const request = mockGeo()
    .mockImplementationOnce((_success, failure) => failure?.({ code: 2 } as GeolocationPositionError))
    .mockImplementationOnce((success) => success({ ...pos, timestamp: Date.now() }))
  await expect(locateOnRoad(new AbortController().signal)).resolves.toMatchObject({ kind: 'fix' })
  expect(request).toHaveBeenCalledTimes(2)
  expect(request.mock.calls.every((call) => call[2]?.maximumAge === 0)).toBe(true)
})

it('diferencia una espera agotada de un permiso denegado en carretera', async () => {
  const request = mockGeo().mockImplementation((_success, failure) => failure?.({ code: 3 } as GeolocationPositionError))
  await expect(locateOnRoad(new AbortController().signal)).resolves.toEqual({ kind: 'timeout' })
  expect(request).toHaveBeenCalledTimes(2)
  request.mockClear().mockImplementation((_success, failure) => failure?.({ code: 1 } as GeolocationPositionError))
  await expect(locateOnRoad(new AbortController().signal)).resolves.toEqual({ kind: 'denied' })
  expect(request).toHaveBeenCalledOnce()
})

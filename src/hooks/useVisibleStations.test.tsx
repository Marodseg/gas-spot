import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { usePreferences } from '../stores/preferences'
import { useSession } from '../stores/session'
import type { Station } from '../types/domain'
import { useVisibleStations } from './useVisibleStations'

function station(id: number, distanceKm: number): Station {
  return {
    id, distanceKm, routeKm: id * 3, name: String(id), brand: String(id), address: '', locality: '',
    municipality: '', province: '', postalCode: '', latitude: 37, longitude: -3,
    schedule: null, saleType: 'public', margin: 'unknown', municipalityId: null,
    updatedAt: null, prices: { Diesel: 1.5 }, services: null,
  }
}

afterEach(() => {
  useSession.setState(useSession.getInitialState(), true)
  usePreferences.setState(usePreferences.getInitialState(), true)
})

describe('visibilidad de gasolineras en ruta', () => {
  it('limita el conjunto a la franja elegida y compara solo el repostaje, no un desvío inventado', () => {
    usePreferences.setState({ mode: 'route', liters: 40 })
    useSession.getState().setStations([station(1, 0.1), station(2, 0.9), station(3, 2.4)])
    const { result } = renderHook(() => useVisibleStations())
    expect(result.current.ranked.map(({ station }) => station.id)).toEqual([1])
    act(() => useSession.getState().setRouteRange(1))
    expect(result.current.ranked.map(({ station }) => station.id)).toEqual([1, 2])
    act(() => useSession.getState().setRouteRange(3))
    expect(result.current.ranked.map(({ station }) => station.id)).toEqual([1, 2, 3])
    expect(result.current.ranked.map((item) => item.cost?.netCostEur)).toEqual([60, 60, 60])
    expect(result.current.ranked.every((item) => !item.isBest)).toBe(true)
  })
  it('solo deja en el filtro corto paradas calculadas de esta ruta', () => {
    usePreferences.setState({ mode: 'route' })
    const route = { id: 'a', distanceKm: 20, durationMinutes: 20, viaRoads: [], line: [] }
    useSession.getState().setRoutes([route])
    useSession.getState().setStations([station(1, 0.03), station(2, 0.4), station(3, 0.02)])
    useSession.getState().saveRoadDetour(route, 2, { extraKm: 0.4, extraMinutes: 1 })
    useSession.getState().saveRoadDetour(route, 3, { extraKm: 6, extraMinutes: 5 })
    useSession.getState().setRouteRange('checked-short')
    const { result } = renderHook(() => useVisibleStations())
    expect(result.current.ranked.map(({ station }) => station.id)).toEqual([2])
    act(() => useSession.getState().setRoutesLoading())
    expect(useSession.getState().roadDetours).toEqual({})
  })
})

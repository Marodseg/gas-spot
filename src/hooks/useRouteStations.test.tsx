import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchAlongRoute } from '../api/precioil/corridor'
import { searchRoutes } from '../api/precioil/routes'
import { usePreferences } from '../stores/preferences'
import { useSession } from '../stores/session'
import type { Place, RouteOption } from '../types/domain'
import { useRouteStations } from './useRouteStations'

vi.mock('../api/precioil/corridor', () => ({ searchAlongRoute: vi.fn() }))
vi.mock('../api/precioil/routes', () => ({ searchRoutes: vi.fn() }))

const from: Place = { latitude: 37.17, longitude: -3.60, label: 'Granada', source: 'search' }
const to: Place = { latitude: 36.75, longitude: -3.52, label: 'Motril', source: 'search' }
const route: RouteOption = {
  id: 'a', distanceKm: 65, durationMinutes: 48, viaRoads: ['A-44'],
  line: [[from.longitude, from.latitude], [to.longitude, to.latitude]],
}

afterEach(() => {
  useSession.setState(useSession.getInitialState(), true)
  usePreferences.setState(usePreferences.getInitialState(), true)
  vi.resetAllMocks()
})

describe('useRouteStations', () => {
  it('reintenta las gasolineras sin pedir rutas ni volver a la primera', async () => {
    const alternative = { ...route, id: 'b' }
    vi.mocked(searchRoutes).mockResolvedValue([route, alternative])
    vi.mocked(searchAlongRoute).mockResolvedValue({ stations: [], failedStretches: 1 })
    usePreferences.setState({ mode: 'route', routeFrom: from, routeTo: to })
    const { unmount } = renderHook(() => useRouteStations())
    await waitFor(() => expect(searchAlongRoute).toHaveBeenCalledTimes(1))
    act(() => useSession.getState().selectRoute(1))
    await waitFor(() => expect(searchAlongRoute).toHaveBeenCalledTimes(2))
    vi.mocked(searchAlongRoute).mockResolvedValue({ stations: [], failedStretches: 0 })
    act(() => useSession.getState().retryCorridor())
    await waitFor(() => expect(useSession.getState().corridorGaps).toBe(0))
    expect(searchAlongRoute).toHaveBeenCalledTimes(3)
    expect(vi.mocked(searchAlongRoute).mock.lastCall?.[0]).toEqual(alternative)
    expect(searchRoutes).toHaveBeenCalledTimes(1)
    expect(useSession.getState().routeIndex).toBe(1)
    unmount()
  })
})

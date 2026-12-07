import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { locateOnRoad } from '../../services/geolocation'
import { usePreferences } from '../../stores/preferences'
import { useSession } from '../../stores/session'
import type { RouteOption, Station } from '../../types/domain'
import type { RankedStation } from '../../utils/ranking'
import { ROAD_FIX_LIFETIME_MS } from '../../utils/route-progress'
import { UpcomingStops } from './UpcomingStops'

vi.mock('../../services/geolocation', () => ({ locateOnRoad: vi.fn() }))
const locate = vi.mocked(locateOnRoad)
const route: RouteOption = {
  id: 'a', line: [[-3.6, 37.17], [-3.6, 37.03]], distanceKm: 16, durationMinutes: 20, viaRoads: ['A-44'],
}
const alternative: RouteOption = {
  ...route, id: 'b', viaRoads: ['A-92'], line: [[-3.6, 37.17], [-3.6, 37.095], [-3.62, 37.03]],
}
const stop = {
  price: 1.48,
  station: {
    id: 5, brand: 'Parada Sur', latitude: 37.08, longitude: -3.6, routeKm: 10, distanceKm: 0,
    roadDetour: { extraKm: 0.3, extraMinutes: 2 },
  } as Station,
} as RankedStation
const sample = () => ({
  kind: 'fix', point: { latitude: 37.1012, longitude: -3.6001 }, timestamp: Date.now(), accuracy: 18,
}) as const

beforeEach(() => {
  usePreferences.getState().setMode('route')
  useSession.getState().setRoutes([route, alternative])
})
afterEach(() => {
  vi.useRealTimers()
  locate.mockReset()
  useSession.setState(useSession.getInitialState(), true)
  usePreferences.setState(usePreferences.getInitialState(), true)
})

describe('modo copiloto', () => {
  it('pide GPS solo al pulsar, confirma el tramo compartido y caduca sin volver a pedirlo', async () => {
    vi.useFakeTimers()
    locate.mockResolvedValue(sample())
    render(<UpcomingStops items={[stop]} hidden={false} />)
    expect(locate).not.toHaveBeenCalled()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Ver paradas desde aquí' })))
    expect(screen.queryByRole('list', { name: 'Próximas gasolineras' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, sigo la ruta A' }))
    expect(screen.getByRole('button', { name: /Parada Sur/ })).toHaveTextContent('300 m y 2 min extra')
    act(() => vi.advanceTimersByTime(ROAD_FIX_LIFETIME_MS + 1))
    expect(screen.queryByRole('list', { name: 'Próximas gasolineras' })).not.toBeInTheDocument()
    expect(screen.getByText(/Tu ubicación ya no es reciente/)).toBeInTheDocument()
    expect(locate).toHaveBeenCalledOnce()
  })

  it('ignora una respuesta tardía al cambiar de ruta', async () => {
    let finish!: (value: ReturnType<typeof sample>) => void
    locate.mockImplementation(() => new Promise((resolve) => { finish = resolve }))
    render(<UpcomingStops items={[stop]} hidden={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver paradas desde aquí' }))
    act(() => useSession.getState().selectRoute(1))
    await act(async () => finish(sample()))
    expect(locate.mock.calls[0]?.[0].aborted).toBe(true)
    expect(screen.getByRole('button', { name: 'Ver paradas desde aquí' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /Sí, sigo la ruta/ })).not.toBeInTheDocument()
  })
})

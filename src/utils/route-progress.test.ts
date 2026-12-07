import { describe, expect, it } from 'vitest'
import type { RouteOption, Station } from '../types/domain'
import type { RankedStation } from './ranking'
import { indexLine, type LngLat } from './route-geometry'
import { formatAhead, matchRouteProgress, upcomingStops } from './route-progress'

function route(line: LngLat[]): RouteOption {
  return { id: 'a', line, distanceKm: 30, durationMinutes: 30, viaRoads: ['A-44'] }
}
const main = route([[-3.6, 37.17], [-3.6, 37.03]])
const loop = route([[-3.6, 37.17], [-3.6, 37.03], [-3.60, 37.17]])
const point = { latitude: 37.10, longitude: -3.60 }
function stop(id: number, latitude: number, option = main): RankedStation {
  const pos = { latitude, longitude: -3.60 }
  const found = indexLine(option.line).locate(pos)
  return { station: { ...pos, id, routeKm: found.routeKm, distanceKm: found.offRouteKm } as Station, price: 1.5 } as RankedStation
}

describe('paradas desde el punto de la ruta', () => {
  it('solo incluye las tres próximas por orden de paso, no por el precio ni por el orden del listado', () => {
    const match = matchRouteProgress(point, 15, [main], 0)
    expect(match.kind).toBe('match')
    if (match.kind !== 'match') return
    const list = upcomingStops([stop(1, 37.12), stop(2, 37.07), stop(3, 37.08), stop(4, 37.09), stop(5, 37.06)], main, match)
    expect(list.map(({ item }) => item.station.id)).toEqual([4, 3, 2])
    expect(list[0]?.aheadKm).toBeCloseTo(1.11, 1)
  })
  it('no promete una estación que el copiloto quizá ya haya pasado', () => {
    const match = matchRouteProgress(point, 85, [main], 0)
    if (match.kind !== 'match') throw Error('Expected a match')
    expect(upcomingStops([stop(1, 37.0998), stop(2, 37.096)], main, match).map(({ item }) => item.station.id)).toEqual([2])
  })
  it('no salta automáticamente a otra ruta si el usuario está lejos de la elegida', () => {
    const other = route([[-3.61, 37.17], [-3.61, 37.03]])
    expect(matchRouteProgress(point, 30, [other, main], 0)).toEqual({ kind: 'off-route' })
  })
  it('pide confirmar la alternativa cuando comparten el tramo', () => {
    const other = route([[-3.6, 37.17], [-3.6, 37.08], [-3.62, 37.03]])
    expect(matchRouteProgress(point, 30, [main, other], 0)).toMatchObject({ kind: 'match', overlaps: true })
  })
  it('no distingue un punto por el que la misma ruta pasa más de una vez', () => {
    expect(matchRouteProgress(point, 30, [loop], 0)).toEqual({ kind: 'ambiguous' })
    expect(upcomingStops([stop(1, 37.09, loop)], loop, { routeKm: 2, afterKm: 2.1 })).toEqual([])
  })
  it('no presenta como carretera una geometría degenerada', () => {
    const repeated = route([[-3.6, 37.10], [-3.6, 37.10]])
    expect(matchRouteProgress(point, 20, [repeated], 0)).toEqual({ kind: 'off-route' })
  })
  it('redondea la distancia estimada en la interfaz', () => {
    expect(formatAhead(0.35)).toBe('A menos de 1 km')
    expect(formatAhead(2.84)).toBe('A unos 3 km')
  })
})

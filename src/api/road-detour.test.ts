import { describe, expect, it } from 'vitest'
import type { RouteOption } from '../types/domain'
import type { LngLat } from '../utils/route-geometry'
import { compareLegs, localDetourPlan, matchesChosenRoute } from './road-detour'

const route: RouteOption = {
  id: 'public-fixture', distanceKm: 30, durationMinutes: 25, viaRoads: ['A-92'],
  line: [[-3.60, 37.17], [-3.30, 37.17]],
}
const middle = { longitude: -3.45, latitude: 37.172 }
const endpoints = [{ longitude: -3.60, latitude: 37.17 }, { longitude: -3.30, latitude: 37.17 }]

function testPlan() {
  const plan = localDetourPlan(route, middle, endpoints)
  if (!plan) throw new Error('test plan should exist')
  return plan
}

describe('desvío por carretera', () => {
  it('solo selecciona puntos del tramo, nunca el origen/destino real ni el ajustado', () => {
    const plan = testPlan()
    expect(plan.before[0]).toBeGreaterThan(-3.59)
    expect(plan.after[0]).toBeLessThan(-3.31)
    expect(plan.bearings).toEqual([90, 90])
    expect(localDetourPlan(route, endpoints[0]!, endpoints)).toBeNull()
    expect(localDetourPlan(route, middle, [{ longitude: plan.after[0], latitude: plan.after[1] }])).toBeNull()
  })

  it('rechaza una carretera distinta aunque mida lo mismo', () => {
    const plan = testPlan()
    const direct = { distance: plan.spanKm * 1000, duration: 300, geometry: { coordinates: [plan.before, plan.after] } }
    expect(matchesChosenRoute(plan, direct)).toBe(true)
    const wrong: LngLat = [middle.longitude, 37.177]
    expect(matchesChosenRoute(plan, { ...direct, geometry: { coordinates: [plan.before, wrong, plan.after] } })).toBe(false)
  })

  it('no confunde que el punto caiga sobre la autovía con una entrada confirmada', () => {
    const plan = testPlan()
    const direct = { distance: plan.spanKm * 1000, duration: 300, geometry: { coordinates: [plan.before, plan.after] } }
    expect(compareLegs(direct, direct, plan.stop)).toBeNull()
    const via = { distance: direct.distance + 2200, duration: 480, geometry: { coordinates: [plan.before, plan.stop, plan.after] } }
    expect(compareLegs(direct, via, plan.stop)).toEqual({ extraKm: 2.2, extraMinutes: 3 })
    expect(compareLegs(direct, { ...via, distance: direct.distance - 200 }, plan.stop)).toBeNull()
  })
})

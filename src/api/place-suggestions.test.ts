import { describe, expect, it } from 'vitest'
import { parsePlaceSuggestions } from './place-suggestions'

const feature = (properties: Record<string, unknown>, coordinates = [-3.6, 37.17]) => ({
  geometry: { coordinates }, properties: { countrycode: 'ES', ...properties },
})

describe('parsePlaceSuggestions', () => {
  it('distingue la ciudad de Granada y elimina el centro arbitrario de la provincia', () => {
    const results = parsePlaceSuggestions({ features: [
      feature({ name: 'Granada', type: 'county', osm_value: 'province', state: 'Andalucía' }, [-3.24, 37.39]),
      feature({ name: 'Granada', type: 'locality', city: 'Casares', state: 'Andalucía' }),
      feature({ name: 'Granada', type: 'city', county: 'Comarca de la Vega de Granada', state: 'Andalucía' }),
      feature({ name: 'Calle Granada', type: 'street', city: 'Ogíjares', postcode: '18151' }),
    ] }, 'granada')
    expect(results.map(({ title, description }) => [title, description])).toEqual([
      ['Granada', 'Ciudad en Andalucía'],
      ['Granada', 'Localidad en Casares, Andalucía'],
      ['Calle Granada', 'Calle en Ogíjares, 18151'],
    ])
  })

  it('pone el barrio antes de los comercios homónimos al buscar Granada centro', () => {
    const results = parsePlaceSuggestions({ features: [
      feature({ name: 'Granada Centro de Estética', type: 'house', city: 'Ávila' }),
      feature({ name: 'Catedral de Granada', type: 'house', district: 'Centro', city: 'Granada' }),
      feature({ name: 'Centro', type: 'district', city: 'Granada', extra: { admin_level: '9' } }),
    ] }, 'Granada centro')
    expect(results[0]).toMatchObject({ title: 'Centro', description: 'Barrio en Granada', label: 'Centro, Granada' })
  })

  it('reconoce Pozo Alcón con provincia y quita resultados duplicados', () => {
    const village = feature({ name: 'Pozo Alcón', type: 'village', county: 'Jaén', state: 'Andalucía' }, [-2.935, 37.703])
    const results = parsePlaceSuggestions({ features: [village, village] }, 'Pozo Alcon, Jaen')
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({ label: 'Pozo Alcón, Jaén', description: 'Municipio en Jaén' })
  })
})

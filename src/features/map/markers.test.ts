import { describe, expect, it } from 'vitest'
import type { RankedStation } from '../../utils/ranking'
import { clusterHtml, clusterLabel, markerHtml, markerLabel } from './markers'

const item = {
  station: { id: 1, brand: 'Repsol' },
  price: 1.429,
  band: 'cheap',
  bandLabel: 'Barato en la zona',
  openStatus: 'closed',
  isBest: true,
} as unknown as RankedStation

describe('marcadores del mapa', () => {
  it('pinta el precio y expone estado sin depender del color', () => {
    const html = markerHtml(item, true)
    expect(html).toContain('1,429 €')
    expect(html).toContain('data-band="cheap"')
    expect(html).toContain('data-selected="true"')
    expect(html).toContain('data-best="true"')
    expect(markerLabel(item)).toBe('Repsol, 1,429 €, Barato en la zona, recomendada, cerrada ahora')
  })

  it('separa la recomendación de los extremos de precio por litro', () => {
    expect(markerHtml({ ...item, priceExtreme: 'max' }, false)).toContain('Más cara')
    expect(markerLabel({ ...item, priceExtreme: 'min' })).toContain('Más barata por litro de los resultados')
    expect(markerHtml(item, false)).not.toContain('Más barata')
  })

  it('muestra ambos extremos aunque estén en un grupo', () => {
    const extremes = { hasMin: true, hasMax: true, maxPrice: '1,899 €' }
    expect(clusterHtml('1,399 €', 4, extremes)).toContain('1,399 € / 1,899 €')
    expect(clusterLabel('1,399 €', 4, extremes)).toContain('incluye la más cara por litro, 1,899 €')
  })

  it('resume un grupo con su precio más barato', () => {
    expect(clusterHtml('1,399 €', 4)).toContain('1,399 €')
    expect(clusterLabel('1,399 €', 4)).toBe('4 gasolineras, desde 1,399 €. Acercar')
  })
})

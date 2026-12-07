import type { PriceBand } from '../../utils/price-scale'
import type { RankedStation } from '../../utils/ranking'
import { formatPrice } from '../../utils/format'

// Markers are plain HTML built by the app and placed as MapLibre markers, so
// there are no image assets for Vite or GitHub Pages to resolve. Glyphs are
// Lucide paths inlined.
const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`

const BAND_GLYPH: Record<PriceBand, string> = {
  cheap: svg('<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>'),
  mid: svg('<path d="M5 12h14"/>'),
  high: svg('<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>'),
  unknown: svg('<path d="M5 12h14"/>'),
}
const BEST_GLYPH = svg('<path d="M20 6 9 17l-5-5"/>')
const extremeLabel = (extreme: RankedStation['priceExtreme']) =>
  extreme === 'min' ? 'Más barata' : extreme === 'max' ? 'Más cara' : ''


export function markerHtml(item: RankedStation, selected: boolean): string {
  const glyph = item.isBest ? BEST_GLYPH : BAND_GLYPH[item.band]
  const extreme = extremeLabel(item.priceExtreme)
  return `<span class="price-pin" data-extreme="${item.priceExtreme ?? ''}" data-band="${item.band}" data-best="${item.isBest}" data-selected="${selected}" data-closed="${item.openStatus === 'closed'}">
    ${extreme ? `<span class="pin-extreme">${extreme}</span>` : ''}
    <span class="price-pin__label"><span class="price-pin__band">${glyph}</span>${formatPrice(item.price)}</span>
    <span class="price-pin__stem"></span>
    <span class="price-pin__dot"></span>
  </span>`
}

/** Accessible name for a marker: brand, price, band and whether it is the recommended one. */
export function markerLabel(item: RankedStation): string {
  const parts = [item.station.brand, formatPrice(item.price), item.bandLabel]
  if (item.priceExtreme) parts.push(`${extremeLabel(item.priceExtreme)} por litro de los resultados`)
  if (item.isBest) parts.push('recomendada')
  if (item.openStatus === 'closed') parts.push('cerrada ahora')
  return parts.join(', ')
}

interface ClusterExtremes {
  hasMin: boolean
  hasMax: boolean
  maxPrice: string | null
}

function clusterExtreme(extremes?: ClusterExtremes) {
  return extremes?.hasMin && extremes.hasMax ? 'both' :
    extremes?.hasMin ? 'min' : extremes?.hasMax ? 'max' : ''
}

export function clusterHtml(cheapest: string | null, count: number, extremes?: ClusterExtremes): string {
  const extreme = clusterExtreme(extremes)
  const tag = extreme === 'both' ? 'Más barata y más cara' :
    extreme === 'min' ? 'Más barata aquí' : extreme === 'max' ? 'Más cara aquí' : ''
  const price = extreme === 'both' ? `${cheapest ?? ''} / ${extremes?.maxPrice ?? ''}` :
    extreme === 'max' ? extremes?.maxPrice : cheapest
  return `<span class="cluster-pin" data-extreme="${extreme}">
    ${tag ? `<span class="pin-extreme">${tag}</span>` : ''}
    ${price ? `<span>${price}</span>` : ''}<span class="cluster-pin__count">${count}</span></span>`
}

/** Accessible name for a cluster button. */
export function clusterLabel(cheapest: string | null, count: number, extremes?: ClusterExtremes): string {
  const parts = [`${count} gasolineras`]
  if (extremes?.hasMin && cheapest) parts.push(`incluye la más barata por litro, ${cheapest}`)
  else if (cheapest) parts.push(`desde ${cheapest}`)
  if (extremes?.hasMax && extremes.maxPrice) parts.push(`incluye la más cara por litro, ${extremes.maxPrice}`)
  return `${parts.join(', ')}. Acercar`
}

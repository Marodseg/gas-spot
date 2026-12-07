import { fold } from './text'

/** Precioil can still return the old sign during the Moeve station rebrand. */
export function stationBrandKey(value: string): string {
  const key = fold(value).toLowerCase()
  return key === 'cepsa' || key === 'moeve' || key === 'moeve / cepsa' ? 'moeve' : key
}

export function stationBrandLabel(value: string): string {
  return stationBrandKey(value) === 'moeve' ? 'Moeve / Cepsa' : value.trim()
}

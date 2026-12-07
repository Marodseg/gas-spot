import { fold } from './text'

/** The official list sometimes includes the site or the old sign in the brand field. */
export function stationBrandKey(value: string): string {
  const name = fold(value).toLowerCase()
  if (/^(cepsa|moeve)(?:$|[ /-])/.test(name)) return 'moeve'
  if (/^bp(?:$|[ -])/.test(name)) return 'bp'
  if (/^repsol(?:$|[ -])/.test(name)) return 'repsol'
  return name
}

export function stationBrandLabel(value: string): string {
  const key = stationBrandKey(value)
  if (key === 'moeve') return 'Moeve / Cepsa'
  if (key === 'bp') return 'BP'
  if (key === 'repsol') return 'Repsol'
  return value.trim()
}

import type { Station } from '../types/domain'
import type { BestStationResult } from './best-station'
import { formatMoney } from './format'

export interface RecommendationCopy {
  title: string
  /** One-line reason shown next to the "Recomendada" label. */
  short: string
  body: string
  estimate: boolean
}

export function describeRecommendation(
  result: BestStationResult,
  stations: readonly Station[],
  fuelLabel: string,
  liters: number,
  /** Along a route the reference is the station with the smallest detour, not the closest one. */
  alongRoute = false,
): RecommendationCopy | null {
  if (result.bestId === null) return null
  const best = stations.find((station) => station.id === result.bestId)
  const nearest = stations.find((station) => station.id === result.baselineId)
  const cheapest = stations.find((station) => station.id === result.cheapestId)
  if (!best || !nearest || !cheapest) return null

  if (stations.length === 1) {
    return { title: 'Un solo resultado', short: 'Única opción con estos filtros', body: 'No hay otra estación con la que comparar.', estimate: false }
  }

  const bestName = displayName(best)
  const cheapestName = displayName(cheapest)
  const reference = alongRoute ? 'la de menor desvío' : 'la más cercana'
  const bestRow = result.rows.find((row) => row.id === best.id)
  const saving = bestRow?.netSavingVsBaselineEur

  if (best.id === nearest.id && cheapest.id === nearest.id) {
    return {
      title: alongRoute ? 'Menor precio y menor desvío' : 'La más cercana también es la más barata',
      short: alongRoute ? 'La más barata y con menos desvío' : 'La más barata y la más cercana',
      body: `${bestName} publica el menor precio de ${fuelLabel} y es ${reference}.`,
      estimate: false,
    }
  }

  if (best.id === nearest.id && cheapest.id !== nearest.id) {
    return {
      title: alongRoute ? 'El desvío no parece compensar' : 'No compensa ir más lejos',
      short: alongRoute ? 'Desviarse más no compensa' : 'Ir más lejos no compensa',
      body: `${cheapestName} es más barata por litro, pero con ${liters} L de ${fuelLabel} el desplazamiento se come el ahorro.`,
      estimate: true,
    }
  }

  if (best.id === cheapest.id && saving !== null && saving !== undefined && saving >= (alongRoute ? 0.50 : 0.15)) {
    return {
      title: 'El desvío puede compensar',
      short: `Unos ${formatMoney(saving)} menos con ${liters} L`,
      body: `Con ${liters} L en ${bestName}, el ahorro estimado frente a ${reference} es de ${formatMoney(saving)}.`,
      estimate: true,
    }
  }

  if (saving !== null && saving !== undefined && saving >= (alongRoute ? 0.50 : 0.15)) {
    return {
      title: 'Esta equilibra precio y distancia',
      short: `Unos ${formatMoney(saving)} menos con ${liters} L`,
      body: `${bestName} no es la más barata ni ${reference}, pero con ${liters} L deja un ahorro estimado de ${formatMoney(saving)}.`,
      estimate: true,
    }
  }

  return {
    title: 'La diferencia es pequeña',
    short: alongRoute ? 'La diferencia es pequeña' : 'Mejor equilibrio precio-distancia',
    body: `Con ${liters} L de ${fuelLabel}, ${bestName} sale parecida a las alternativas. Comprueba el acceso y el precio antes de decidir.`,
    estimate: true,
  }
}

function displayName(station: Station): string {
  return station.brand || station.name
}

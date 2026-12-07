import { roundMoney } from './numbers'

export interface StationQuote {
  id: number
  pricePerLiter: number | null
  distanceKm: number
}

export interface CostAssumptions {
  liters: number
  consumptionLitersPer100Km: number
  roundTrip: boolean
  /** In route mode distance is already the full estimated detour. */
  distanceBasis?: 'route-detour'
}

export interface StationCost {
  id: number
  pricePerLiter: number | null
  distanceKm: number
  fuelCostEur: number | null
  extraDistanceKm: number
  travelCostEur: number | null
  netCostEur: number | null
  fuelSavingVsBaselineEur: number | null
  netSavingVsBaselineEur: number | null
}

export interface BestStationResult {
  assumptionsValid: boolean
  baselineId: number | null
  cheapestId: number | null
  bestId: number | null
  rows: StationCost[]
}

/**
 * Coste neto = litros × precio oficial + coste estimado del desvío.
 *
 * Cerca de un lugar se compara la distancia adicional sobre la estación más cercana.
 * En ruta se cobra el desvío completo de cada estación, incluida la de referencia.
 * Los kilómetros se valoran al precio de referencia. La ida y vuelta solo duplica la distancia fuera del modo En ruta.
 *
 * Es una estimación para decidir. No es un peaje, ni un dato oficial.
 */
export function calculateBestStation(
  stations: readonly StationQuote[],
  assumptions: CostAssumptions,
): BestStationResult {
  const assumptionsValid =
    Number.isFinite(assumptions.liters) && assumptions.liters > 0 &&
    Number.isFinite(assumptions.consumptionLitersPer100Km) && assumptions.consumptionLitersPer100Km >= 0
  const priced = stations.filter(
    (station): station is StationQuote & { pricePerLiter: number } =>
      station.pricePerLiter !== null && Number.isFinite(station.pricePerLiter) && station.pricePerLiter > 0 &&
      Number.isFinite(station.distanceKm) && station.distanceKm >= 0,
  )
  const baseline = cheapestDistance(priced)
  const cheapest = lowestPrice(priced)
  const referencePrice = baseline?.pricePerLiter ?? null
  const alongRoute = assumptions.distanceBasis === 'route-detour'
  const tripFactor = !alongRoute && assumptions.roundTrip ? 2 : 1
  const estimateTravel = (km: number, price: number) =>
    roundMoney((km * tripFactor * assumptions.consumptionLitersPer100Km * price) / 100)

  const rows = stations.map((station) => {
    const price = station.pricePerLiter
    const extraDistanceKm =
      baseline && price !== null && Number.isFinite(station.distanceKm) && station.distanceKm >= 0
        ? Math.max(0, station.distanceKm - baseline.distanceKm)
        : 0
    if (!assumptionsValid || price === null || !Number.isFinite(price) || price <= 0 ||
        !Number.isFinite(station.distanceKm) || station.distanceKm < 0 || referencePrice === null || !baseline) {
      return emptyCost(station, extraDistanceKm)
    }
    const fuelCostEur = roundMoney(assumptions.liters * price)
    const travelCostEur = estimateTravel(alongRoute ? station.distanceKm : extraDistanceKm, referencePrice)
    const netCostEur = roundMoney(fuelCostEur + travelCostEur)
    const baselineFuel = roundMoney(assumptions.liters * baseline.pricePerLiter)
    const baselineNet = baselineFuel + (alongRoute ? estimateTravel(baseline.distanceKm, referencePrice) : 0)
    return {
      id: station.id,
      pricePerLiter: price,
      distanceKm: station.distanceKm,
      fuelCostEur,
      extraDistanceKm,
      travelCostEur,
      netCostEur,
      fuelSavingVsBaselineEur: roundMoney(baselineFuel - fuelCostEur),
      netSavingVsBaselineEur: roundMoney(baselineNet - netCostEur),
    }
  })

  const best = rows
    .filter((row) => row.netCostEur !== null)
    .sort(compareCost)[0]

  return {
    assumptionsValid,
    baselineId: baseline?.id ?? null,
    cheapestId: cheapest?.id ?? null,
    bestId: assumptionsValid ? (best?.id ?? null) : (cheapest?.id ?? null),
    rows,
  }
}

export function costById(result: BestStationResult): Map<number, StationCost> {
  return new Map(result.rows.map((row) => [row.id, row]))
}

function emptyCost(station: StationQuote, extraDistanceKm: number): StationCost {
  return {
    id: station.id,
    pricePerLiter: station.pricePerLiter,
    distanceKm: station.distanceKm,
    fuelCostEur: null,
    extraDistanceKm,
    travelCostEur: null,
    netCostEur: null,
    fuelSavingVsBaselineEur: null,
    netSavingVsBaselineEur: null,
  }
}

function cheapestDistance(
  stations: readonly (StationQuote & { pricePerLiter: number })[],
): (StationQuote & { pricePerLiter: number }) | undefined {
  return [...stations].sort((left, right) => {
    if (left.distanceKm !== right.distanceKm) return left.distanceKm - right.distanceKm
    if (left.pricePerLiter !== right.pricePerLiter) return left.pricePerLiter - right.pricePerLiter
    return left.id - right.id
  })[0]
}

function lowestPrice(
  stations: readonly (StationQuote & { pricePerLiter: number })[],
): (StationQuote & { pricePerLiter: number }) | undefined {
  return [...stations].sort((left, right) => {
    if (left.pricePerLiter !== right.pricePerLiter) return left.pricePerLiter - right.pricePerLiter
    if (left.distanceKm !== right.distanceKm) return left.distanceKm - right.distanceKm
    return left.id - right.id
  })[0]
}

function compareCost(left: StationCost, right: StationCost): number {
  const leftNet = left.netCostEur ?? Number.POSITIVE_INFINITY
  const rightNet = right.netCostEur ?? Number.POSITIVE_INFINITY
  if (leftNet !== rightNet) return leftNet - rightNet
  if (left.distanceKm !== right.distanceKm) return left.distanceKm - right.distanceKm
  const leftPrice = left.pricePerLiter ?? Number.POSITIVE_INFINITY
  const rightPrice = right.pricePerLiter ?? Number.POSITIVE_INFINITY
  if (leftPrice !== rightPrice) return leftPrice - rightPrice
  return left.id - right.id
}

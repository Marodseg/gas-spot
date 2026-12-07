import { Clock, RotateCcw, SlidersHorizontal, Tag, Route } from 'lucide-react'
import { useState } from 'react'
import { Chip } from '../../components/ui/Chip'
import { ChoiceSheet } from '../../components/ui/ChoiceSheet'
import { usePreferences } from '../../stores/preferences'
import { useSession } from '../../stores/session'
import { DEFAULT_ROUTE_RANGE, ROUTE_RANGES, routeRangeLabel } from '../../utils/route-stops'
import type { SortMode } from '../../types/domain'
import { stationBrandKey, stationBrandLabel } from '../../utils/station-brand'
import { formatPriceValue } from '../../utils/format'

const RADII = [2, 5, 10, 20, 30].map((radius) => ({ value: radius, label: `${radius} km` }))

const SORTS: { value: SortMode; label: string }[] = [
  { value: 'recommended', label: 'Recomendadas' },
  { value: 'price', label: 'Más baratas' },
  { value: 'distance', label: 'Más cercanas' },
]

// Along a route "distance" orders by kilometre of the trip, and the radius does not apply.
const ROUTE_SORTS: { value: SortMode; label: string }[] = [
  { value: 'distance', label: 'En orden de ruta' },
  { value: 'price', label: 'Más baratas' },
  { value: 'route_offset', label: 'Más pegadas al trazado' },
]

interface FilterBarProps {
  brands: string[]
  activeFilters: number
  alongRoute?: boolean
}

export function FilterBar({ brands, activeFilters, alongRoute = false }: FilterBarProps) {
  const routeRange = useSession((state) => state.routeRangeKm)
  const radiusKm = usePreferences((state) => state.radiusKm)
  const sort = usePreferences((state) => state.sort)
  const openNow = usePreferences((state) => state.openNow)
  const brand = usePreferences((state) => state.brand)
  const maxPrice = usePreferences((state) => state.maxPrice)
  const [moreOpen, setMoreOpen] = useState(false)
  const brandValue = brand ? stationBrandKey(brand) : ''
  const brandOptions = [{ value: '', label: 'Todas las marcas' }, ...[...brands].sort((a, b) => a.localeCompare(b, 'es')).map((name) => ({
    value: stationBrandKey(name), label: name,
  }))]
  if (brand && !brandOptions.some((option) => option.value === brandValue)) {
    brandOptions.push({ value: brandValue, label: stationBrandLabel(brand) })
  }

  return (
    <div className="space-y-3">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:-mx-5 md:px-5" role="group" aria-label="Filtros">
        {alongRoute ? (
          <ChoiceSheet
            label="Cercanía a la ruta"
            title="Distancia al trazado"
            description="Junto al trazado mide hasta 150 m en línea recta. Desvío corto muestra solo paradas ya calculadas: hasta 500 m y 2 min extra por carretera."
            icon={<Route aria-hidden className="size-3.5 shrink-0" />}
            value={routeRange}
            options={[...ROUTE_RANGES, 'checked-short' as const].map((value) => ({ value, label: routeRangeLabel(value) }))}
            highlighted={routeRange === DEFAULT_ROUTE_RANGE}
            onChange={(value) => useSession.getState().setRouteRange(value)}
          />
        ) : null}
        <ChoiceSheet
          label="Marca" title="Marca de gasolinera" searchPlaceholder="Buscar marca"
          icon={<Tag aria-hidden className="size-3.5 shrink-0" />}
          value={brandValue}
          highlighted={brandValue !== ''}
          options={brandOptions}
          className="max-w-40"
          onChange={(value) => usePreferences.getState().setBrand(
            value ? brandOptions.find((option) => option.value === value)?.label ?? value : null,
          )}
        />
        <ChoiceSheet
          label="Ordenar"
          value={alongRoute && sort === 'recommended' ? 'distance' : !alongRoute && sort === 'route_offset' ? 'recommended' : sort}
          options={alongRoute ? ROUTE_SORTS : SORTS}
          onChange={(value) => usePreferences.getState().setSort(value)}
        />
        {alongRoute ? null : (
          <ChoiceSheet
            label="Distancia máxima"
            value={radiusKm}
            options={RADII}
            onChange={(value) => usePreferences.getState().setRadiusKm(value)}
          />
        )}
        <Chip active={openNow} aria-label="Abiertas ahora" onClick={() => usePreferences.getState().setOpenNow(!openNow)}>
          <Clock aria-hidden className="size-3.5" />
          Abiertas
        </Chip>
        <Chip active={maxPrice !== null || moreOpen} aria-pressed={undefined} aria-expanded={moreOpen} onClick={() => setMoreOpen((value) => !value)}>
          <SlidersHorizontal aria-hidden className="size-3.5" />
          {maxPrice !== null ? 'Filtros (1)' : 'Filtros'}
        </Chip>
        {activeFilters > 0 ? (
          <Chip onClick={() => usePreferences.getState().clearFilters()} aria-label="Quitar filtros" className="text-muted">
            <RotateCcw aria-hidden className="size-3.5" />
            Quitar
          </Chip>
        ) : null}
      </div>
      {moreOpen ? (
        <div className="animate-fade-up rounded-md border border-line bg-surface p-3">
          {/* Remount when cleared from outside so the draft resets too. */}
          <MaxPriceField key={maxPrice === null ? 'empty' : 'set'} value={maxPrice} />
        </div>
      ) : null}
    </div>
  )
}

/** Local draft so "1," can be typed before it becomes a number. */
function MaxPriceField({ value }: { value: number | null }) {
  const [draft, setDraft] = useState(value === null ? '' : formatPriceValue(value))
  return (
    <label className="grid min-w-0 gap-1.5 text-caption font-semibold text-muted">
      Precio máximo
      <span className="flex h-11 items-center rounded-sm border border-line-strong bg-surface px-3 focus-within:border-accent">
        <input
          inputMode="decimal"
          className="tabular w-full min-w-0 flex-1 bg-transparent text-body font-normal text-ink outline-none placeholder:text-subtle"
          placeholder="Sin límite"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            const normalized = event.target.value.replace(',', '.').trim()
            if (!normalized) {
              usePreferences.getState().setMaxPrice(null)
              return
            }
            const next = Number(normalized)
            if (Number.isFinite(next)) usePreferences.getState().setMaxPrice(next)
          }}
        />
        <span className="text-body-sm font-normal text-muted">€/L</span>
      </span>
    </label>
  )
}

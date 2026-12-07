import { Route } from 'lucide-react'
import { ChoiceSheet } from '../../components/ui/ChoiceSheet'
import { useSession } from '../../stores/session'
import { formatDistance, formatDuration } from '../../utils/format'

export function RoutePicker() {
  const routes = useSession((state) => state.routes)
  const routeIndex = useSession((state) => state.routeIndex)
  const current = routes[routeIndex]
  if (!current) return null

  const fastest = Math.min(...routes.map((route) => route.durationMinutes))
  const summary = current.viaRoads.length
    ? `Ruta ${String.fromCharCode(65 + routeIndex)} por ${current.viaRoads.slice(0, 2).join(' y ')}`
    : `Ruta ${String.fromCharCode(65 + routeIndex)}`
  if (routes.length === 1) {
    return (
      <p className="flex items-center gap-2 rounded-md border border-line bg-raised px-3 py-2 text-body-sm">
        <Route aria-hidden className="size-4 shrink-0 text-accent" />
        <span className="min-w-0 flex-1 truncate font-semibold">{summary}</span>
        <span className="shrink-0 text-muted">{formatDuration(current.durationMinutes)}</span>
      </p>
    )
  }
  return (
    <ChoiceSheet
      label="Cambiar ruta"
      title="Rutas disponibles"
      summary={`${summary}, ${formatDuration(current.durationMinutes)}`}
      description="Elige la carretera que vas a seguir. Las paradas se buscan en esa ruta."
      icon={<Route aria-hidden className="size-4 shrink-0 text-accent" />}
      value={routeIndex}
      options={routes.map((route, index) => {
        const letter = String.fromCharCode(65 + index)
        const roads = route.viaRoads.length ? ` por ${route.viaRoads.join(', ')}` : ''
        const extra = Math.round(route.durationMinutes - fastest)
        const difference = extra > 0 ? ` (${formatDuration(extra)} más)` : ' (entre las más rápidas)'
        return { value: index, label: `Ruta ${letter}${roads}, ${formatDistance(route.distanceKm)} en ${formatDuration(route.durationMinutes)}${difference}` }
      })}
      onChange={(index) => useSession.getState().selectRoute(index)}
      className="max-w-full"
    />
  )
}

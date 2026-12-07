import { ArrowUpRight, LocateFixed, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Price } from '../../components/ui/Price'
import { locateOnRoad } from '../../services/geolocation'
import { usePreferences } from '../../stores/preferences'
import { useSession } from '../../stores/session'
import type { RouteOption } from '../../types/domain'
import type { RankedStation } from '../../utils/ranking'
import { formatAhead, matchRouteProgress, ROAD_FIX_LIFETIME_MS, upcomingStops } from '../../utils/route-progress'
import { formatRoadDetour } from '../../utils/route-stops'

type Fix = { routeKm: number; afterKm: number; expiresAt: number }
type Reading =
  | { kind: 'idle' | 'loading' | 'ambiguous' | 'off-route' | 'denied' | 'imprecise' | 'unavailable' | 'timeout' | 'expired' }
  | { kind: 'confirm' | 'ready'; fix: Fix }

const errors = {
  ambiguous: 'La ruta pasa cerca de este punto más de una vez. No podemos saber qué tramo llevas.',
  'off-route': 'No te encontramos cerca de la ruta elegida. Comprueba que has seleccionado la carretera por la que vas.',
  denied: 'El navegador no tiene permiso de ubicación. Actívalo para buscar desde aquí, o sigue usando el listado de abajo.',
  imprecise: 'La ubicación no es suficientemente precisa para distinguir la carretera. Prueba de nuevo en un punto más despejado.',
  unavailable: 'El navegador no ha podido obtener tu ubicación. Revisa que la localización esté activada. Puedes seguir viendo el listado de la ruta.',
  timeout: 'La ubicación está tardando demasiado. Si estás en interior, prueba desde un sitio más despejado o sigue usando el listado.',
  expired: 'Tu ubicación ya no es reciente. Actualízala para ver las próximas paradas.',
}

export function UpcomingStops({ items, hidden }: { items: RankedStation[]; hidden: boolean }) {
  const mode = usePreferences((state) => state.mode)
  const routes = useSession((state) => state.routes)
  const index = useSession((state) => state.routeIndex)
  if (mode !== 'route' || !routes[index]) return null
  return <RoadPanel key={`${index}:${routes[index].id}`} routes={routes} index={index} items={items} hidden={hidden} />
}

function RoadPanel({ routes, index, items, hidden }: {
  routes: RouteOption[]; index: number; items: RankedStation[]; hidden: boolean
}) {
  const [reading, setReading] = useState<Reading>({ kind: 'idle' })
  const pending = useRef<AbortController | null>(null)
  const route = routes[index]!
  const routeName = `Ruta ${String.fromCharCode(65 + index)}${route.viaRoads.length ? ` por ${route.viaRoads.slice(0, 2).join(' y ')}` : ''}`
  const fix = 'fix' in reading ? reading.fix : null
  const status = useSession((state) => state.status)
  const destination = usePreferences((state) => state.routeTo?.label)
  const stops = useMemo(() => reading.kind === 'ready' ? upcomingStops(items, route, reading.fix) : [], [items, route, reading])

  useEffect(() => () => pending.current?.abort(), [])
  useEffect(() => {
    if (!fix) return
    const expire = () => {
      if (Date.now() >= fix.expiresAt) setReading({ kind: 'expired' })
    }
    const timer = window.setTimeout(expire, Math.max(0, fix.expiresAt - Date.now()))
    document.addEventListener('visibilitychange', expire)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', expire)
    }
  }, [fix])

  function reset() {
    pending.current?.abort()
    pending.current = null
    setReading({ kind: 'idle' })
  }

  async function find() {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setReading({ kind: 'loading' })
    useSession.getState().setSheet('full')
    const timer = window.setTimeout(() => {
      controller.abort()
      if (pending.current === controller) {
        pending.current = null
        setReading({ kind: 'timeout' })
      }
    }, 22_000)
    try {
      const result = await locateOnRoad(controller.signal)
      if (controller.signal.aborted || useSession.getState().routes[useSession.getState().routeIndex] !== route) return
      if (result.kind !== 'fix') return setReading({ kind: result.kind })
      const match = matchRouteProgress(result.point, result.accuracy, routes, index)
      if (match.kind !== 'match') return setReading({ kind: match.kind })
      setReading({
        kind: match.overlaps ? 'confirm' : 'ready',
        fix: { routeKm: match.routeKm, afterKm: match.afterKm, expiresAt: result.timestamp + ROAD_FIX_LIFETIME_MS },
      })
    } finally {
      window.clearTimeout(timer)
      if (pending.current === controller) pending.current = null
    }
  }

  return (
    <section hidden={hidden} aria-labelledby="road-panel-title" className="mb-3 rounded-lg border border-line bg-surface p-3">
      <div className="flex items-start gap-2">
        <LocateFixed aria-hidden className="mt-0.5 size-5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <h2 id="road-panel-title" className="font-semibold">Ya estoy en carretera</h2>
          {reading.kind === 'idle' ? <p className="text-body-sm text-muted">Próximas paradas en la ruta elegida. Solo para el copiloto o con el coche parado.</p> : null}
        </div>
        {reading.kind !== 'idle' ? (
          <Button size="icon" variant="ghost" className="-mt-2 -mr-2" onClick={reset} aria-label="Cerrar próximas paradas">
            <X aria-hidden className="size-4" />
          </Button>
        ) : null}
      </div>
      <div aria-live="polite">
        {reading.kind in errors ? <p className="mt-2 text-body-sm">{errors[reading.kind as keyof typeof errors]}</p> : null}
        {reading.kind === 'confirm' ? (
          <p className="mt-2 text-body-sm">En este punto coinciden varias rutas. Confirma que sigues la <strong>{routeName}</strong>{destination ? ` hacia ${destination}` : ''} o elige otra arriba.</p>
        ) : null}
        {reading.kind === 'ready' ? (
          <>
            <h3 className="mt-2 text-body-sm font-semibold">Próximas paradas: {routeName}</h3>
            {destination ? <p className="truncate text-caption text-muted">En dirección a {destination}</p> : null}
            {stops.length > 0 ? (
              <ol aria-label="Próximas gasolineras" className="mt-1 divide-y divide-line">
                {stops.map(({ item, aheadKm }) => {
                  const { station } = item
                  return (
                    <li key={station.id}>
                      <button type="button" className="flex min-h-14 w-full items-center gap-2 py-2 text-left hover:bg-raised" onClick={() => {
                        if (Date.now() >= reading.fix.expiresAt) setReading({ kind: 'expired' })
                        else useSession.getState().selectStation(station.id)
                      }}>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body-sm font-semibold">{station.brand || station.name || 'Gasolinera'}{station.locality ? ` · ${station.locality}` : ''}</span>
                          <span className="block text-caption text-muted">
                            {formatAhead(aheadKm)}. {station.roadDetour ? formatRoadDetour(station.roadDetour) : 'Acceso sin comprobar'}
                          </span>
                        </span>
                        <Price value={item.price} size="md" />
                        <ArrowUpRight aria-hidden className="size-4 shrink-0 text-muted" />
                      </button>
                    </li>
                  )
                })}
              </ol>
            ) : <p className="mt-1 text-body-sm text-muted">{status === 'loading' ? 'Todavía estamos buscando gasolineras en la ruta.' : status === 'error' ? 'No se han podido cargar las gasolineras de la ruta.' : 'No encontramos paradas por delante con estos filtros. Prueba ampliando la cercanía o quitando algún filtro.'}</p>}
            {stops.length ? <p className="mt-1 text-caption text-muted">Distancia aproximada por el trazado, sin contar el desvío. No se actualiza sola.</p> : null}
          </>
        ) : null}
      </div>
      <div className="mt-2">
        {reading.kind === 'confirm' ? (
          <Button variant="secondary" onClick={() => setReading(Date.now() < reading.fix.expiresAt ? { kind: 'ready', fix: reading.fix } : { kind: 'expired' })}>
            Sí, sigo la ruta {String.fromCharCode(65 + index)}
          </Button>
        ) : (
          <Button variant={reading.kind === 'idle' ? 'primary' : 'secondary'} loading={reading.kind === 'loading'} onClick={() => void find()}>
            {reading.kind === 'idle' ? 'Ver paradas desde aquí' : reading.kind === 'loading' ? 'Buscando tu ubicación…' : 'Actualizar ubicación'}
          </Button>
        )}
      </div>
      {reading.kind === 'idle' ? <p className="mt-1 text-caption text-muted">Usamos tu ubicación una vez, sin enviarla ni guardarla.</p> : null}
    </section>
  )
}

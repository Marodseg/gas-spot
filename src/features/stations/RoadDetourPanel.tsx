import { Route, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { estimateRoadDetour, localDetourPlan } from '../../api/road-detour'
import { Button } from '../../components/ui/Button'
import { usePreferences } from '../../stores/preferences'
import { useSession } from '../../stores/session'
import type { Station } from '../../types/domain'
import { formatRoadDetour } from '../../utils/route-stops'

export function RoadDetourPanel({ station }: { station: Station }) {
  const route = useSession((state) => state.routes[state.routeIndex])
  const result = useSession((state) => state.roadDetours[station.id])
  const from = usePreferences((state) => state.routeFrom)
  const to = usePreferences((state) => state.routeTo)
  const { latitude, longitude } = station
  const plan = useMemo(() => route && from && to ? localDetourPlan(route, { latitude, longitude }, [from, to]) : null,
    [route, latitude, longitude, from, to])
  const [status, setStatus] = useState<'idle' | 'loading' | 'unavailable' | 'uncertain'>('idle')
  const dialog = useRef<HTMLDialogElement>(null)
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => request.current?.abort()
  }, [plan])

  async function check() {
    dialog.current?.close()
    if (!plan || !route || request.current) return
    const controller = new AbortController()
    request.current = controller
    setStatus('loading')
    try {
      const reading = await estimateRoadDetour(plan, controller.signal)
      if (controller.signal.aborted) return
      if (reading.status === 'ok') {
        useSession.getState().saveRoadDetour(route, station.id, reading.value)
        setStatus('idle')
      } else {
        setStatus(reading.status)
      }
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  return (
    <section className="mt-4 rounded-md border border-line bg-surface p-3" aria-label="Desvío por carretera">
      <div className="flex items-center gap-2 font-semibold text-ink">
        {result ? <ShieldCheck aria-hidden className="size-4 text-accent" /> : <Route aria-hidden className="size-4 text-accent" />}
        <h3 className="text-body-sm">Desvío por carretera</h3>
      </div>
      {result ? (
        <div className="mt-2" role="status">
          <p className="text-title font-semibold tabular">{formatRoadDetour(result)}</p>
          <p className="mt-1 text-caption text-muted">
            Estimación para salir y volver a la ruta. No incluye tráfico, cierres recientes ni tiempo de repostaje.
          </p>
          <p className="mt-1 text-caption text-muted">
            <a className="underline" href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">FOSSGIS</a>
            {' con datos de '}
            <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>
            {'. '}
            <a className="underline" href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Corregir el mapa</a>
          </p>
        </div>
      ) : (
        <>
          <p className="mt-1 text-body-sm text-muted" role="status">
            {!plan ? 'No se puede medir esta parada sin acercarse demasiado a un extremo del viaje. Puedes abrirla en Maps.'
              : status === 'loading' ? 'Comparando el tramo con y sin la parada…'
              : status === 'uncertain' ? 'El acceso no ha quedado claro. Comprueba la salida en Maps.'
              : status === 'unavailable' ? 'No hemos podido calcular el desvío. Puedes reintentar o abrir Maps.'
              : 'No basta con que esté cerca en el mapa. Compara el tramo con y sin la parada.'}
          </p>
          {plan ? (
            <Button className="mt-2" variant="secondary" size="sm" loading={status === 'loading'} onClick={() => dialog.current?.showModal()}>
              Comprobar desvío
            </Button>
          ) : null}
        </>
      )}
      <dialog ref={dialog} className="choice-dialog" aria-label="Antes de comprobar el desvío"
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close() }}>
        <div className="choice-dialog-content p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <h3 className="text-heading font-semibold">Antes de comprobar el desvío</h3>
          <p className="mt-2 text-body text-muted">
            Solo si aceptas, enviaremos la gasolinera y dos puntos cercanos del tramo al servicio de rutas de{' '}
            <a className="underline" href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">FOSSGIS</a>.
            Se hacen hasta dos consultas y el servicio puede registrarlas. No se envían tu GPS ni el origen o destino del viaje.
          </p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => dialog.current?.close()}>Ahora no</Button>
            <Button onClick={() => void check()}>Enviar y calcular</Button>
          </div>
        </div>
      </dialog>
    </section>
  )
}

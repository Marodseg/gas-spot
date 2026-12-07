import { LoaderCircle, LocateFixed, MapPin, Search, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { searchPlaces } from '../../api/geocode'
import type { PlaceSuggestion } from '../../api/place-suggestions'
import { useSession } from '../../stores/session'
import type { Place } from '../../types/domain'
import { choosePlace, requestLocation } from './choose-place'

const MIN_QUERY = 2

interface PlaceSearchProps {
  /** Floating over the map (mobile) gets an elevated surface. */
  floating?: boolean
  /** Part of a combined card (route origin/destination): no border or shadow of its own. */
  bare?: boolean
  /** Chosen place shown when not typing. Defaults to the nearby-search origin. */
  value?: Place | null
  /** What choosing a place does. Defaults to searching around it. */
  onChoose?: (place: Place) => void
  /** Accessible name of the field. */
  label?: string
  placeholder?: string
  icon?: ReactNode
  /** Offers "use my location" when the field is empty. */
  locate?: boolean
  /** Lets other parts of the UI focus this field. */
  name?: string
}

export function PlaceSearch({
  floating = false,
  bare = false,
  value,
  onChoose = choosePlace,
  label = 'Buscar ciudad, dirección o código postal',
  placeholder = 'Buscar ciudad o dirección',
  icon,
  locate = true,
  name,
}: PlaceSearchProps) {
  const sessionOrigin = useSession((state) => state.origin)
  const origin = value === undefined ? sessionOrigin : value
  const locating = useSession((state) => state.locating)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [result, setResult] = useState<{ query: string; places: PlaceSuggestion[]; failed: boolean }>({
    query: '',
    places: [],
    failed: false,
  })
  const inputRef = useRef<HTMLInputElement>(null)
  const suggestionsRef = useRef<HTMLDivElement>(null)
  const [suggestionsHeight, setSuggestionsHeight] = useState<number>()
  const listId = useId()
  const debounced = useDebounced(query, 300)
  const queryKey = debounced.trim()
  const typed = query.trim()
  const settled = result.query === queryKey && queryKey === typed
  // Never let an old query send the user to the wrong city while a newer one is pending.
  const results = settled ? result.places : []
  const searching = typed.length >= MIN_QUERY && !settled
  const showPanel = open && typed.length >= MIN_QUERY

  useEffect(() => {
    if (!open || queryKey.length < MIN_QUERY) return undefined
    const controller = new AbortController()
    void searchPlaces(queryKey, sessionOrigin ?? undefined, controller.signal)
      .then((places) => {
        if (controller.signal.aborted) return
        setActive(0)
        setResult({ query: queryKey, places, failed: false })
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setResult({ query: queryKey, places: [], failed: true })
      })
    return () => controller.abort()
  }, [open, queryKey, sessionOrigin])

  useLayoutEffect(() => {
    if (!showPanel) return undefined
    const viewport = window.visualViewport
    const measure = () => {
      const top = suggestionsRef.current?.getBoundingClientRect().top
      if (top === undefined) return
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight
      setSuggestionsHeight(Math.max(44, Math.min(288, Math.floor(bottom - top - 8))))
    }
    measure()
    viewport?.addEventListener('resize', measure)
    viewport?.addEventListener('scroll', measure)
    window.addEventListener('resize', measure)
    return () => {
      viewport?.removeEventListener('resize', measure)
      viewport?.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [showPanel])

  function select({ label, latitude, longitude, source }: PlaceSuggestion) {
    onChoose({ label, latitude, longitude, source })
    setQuery('')
    setOpen(false)
    inputRef.current?.blur()
  }

  return (
    <div className="relative">
      <label className="sr-only" htmlFor={`${listId}-input`}>
        {label}
      </label>
      <div
        className={`flex items-center gap-2 pr-1 transition-shadow duration-150 ${
          bare
            ? 'h-11 pl-3'
            : `h-12 rounded-full border bg-surface pl-4 focus-within:border-accent ${
                floating ? 'border-transparent shadow-md' : 'border-line-strong'
              }`
        }`}
      >
        {searching ? (
          <LoaderCircle aria-hidden className="size-4.5 shrink-0 animate-spin text-muted" />
        ) : (
          (icon ?? <Search aria-hidden className="size-4.5 shrink-0 text-muted" />)
        )}
        <input
          ref={inputRef}
          id={`${listId}-input`}
          name={name}
          role="combobox"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showPanel && results[active] ? `${listId}-${active}` : undefined}
          value={query}
          placeholder={origin ? origin.label : placeholder}
          className={`h-full min-w-0 flex-1 bg-transparent text-body outline-none [&::-webkit-search-cancel-button]:hidden ${
            origin ? 'font-medium placeholder:text-ink' : 'placeholder:text-subtle'
          }`}
          onChange={(event) => {
            setQuery(event.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(event) => {
            if (showPanel && event.key === 'ArrowDown') {
              event.preventDefault()
              setActive((index) => Math.min(index + 1, Math.max(0, results.length - 1)))
            } else if (showPanel && event.key === 'ArrowUp') {
              event.preventDefault()
              setActive((index) => Math.max(index - 1, 0))
            } else if (showPanel && event.key === 'Enter' && results[active]) {
              event.preventDefault()
              select(results[active])
            } else if (event.key === 'Escape') {
              setOpen(false)
            }
          }}
        />
        {query ? (
          <button
            type="button"
            aria-label="Borrar búsqueda"
            className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/6"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setQuery('')
              inputRef.current?.focus()
            }}
          >
            <X aria-hidden className="size-4" />
          </button>
        ) : locate ? (
          <button
            type="button"
            aria-label={locating ? 'Buscando tu ubicación' : 'Usar mi ubicación'}
            title="Usar mi ubicación"
            disabled={locating}
            className={`grid size-10 shrink-0 place-items-center rounded-full hover:bg-ink/6 disabled:opacity-60 ${
              origin?.source === 'geolocation' ? 'text-accent' : 'text-muted'
            }`}
            onClick={() => void requestLocation(onChoose)}
          >
            {locating ? (
              <LoaderCircle aria-hidden className="size-4.5 animate-spin" />
            ) : (
              <LocateFixed aria-hidden className="size-4.5" />
            )}
          </button>
        ) : null}
      </div>
      {showPanel ? (
        <div
          ref={suggestionsRef}
          className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-md border border-line bg-surface shadow-lg"
        >
          {results.length > 0 ? (
            <ul id={listId} role="listbox" aria-label="Lugares" className="scroll-area max-h-72 overflow-auto overscroll-contain p-1"
              style={{ maxHeight: suggestionsHeight }}
            >
              {results.map((place, index) => (
                <li
                  key={place.id}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-3 py-2 text-body ${
                    index === active ? 'bg-raised' : ''
                  }`}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => select(place)}
                >
                  <MapPin aria-hidden className="size-4 shrink-0 text-muted" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{place.title}</span>
                    <span className="block truncate text-caption text-muted">{place.description}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p id={listId} role="status" className="px-4 py-3 text-body-sm text-muted">
              {searching ? 'Buscando…' : result.failed ? 'No hemos podido buscar. Revisa tu conexión.' : 'Sin coincidencias en España.'}
            </p>
          )}
        </div>
      ) : null}
    </div>
  )
}

function useDebounced(value: string, delayMs: number): string {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}

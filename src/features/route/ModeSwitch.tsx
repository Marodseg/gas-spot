import { LocateFixed, Route } from 'lucide-react'
import { usePreferences } from '../../stores/preferences'
import type { SearchMode } from '../../types/domain'
import { switchMode } from '../search/choose-place'

const MODES: { id: SearchMode; label: string; icon: typeof Route }[] = [
  { id: 'nearby', label: 'Cerca', icon: LocateFixed },
  { id: 'route', label: 'En ruta', icon: Route },
]

/** Segmented control: stations around a place, or along a trip. */
export function ModeSwitch() {
  const mode = usePreferences((state) => state.mode)
  return (
    <div role="radiogroup" aria-label="Dónde buscar" className="grid grid-cols-2 gap-1 rounded-full bg-raised p-1">
      {MODES.map((option) => {
        const Icon = option.icon
        const checked = mode === option.id
        return (
          <label key={option.id} className="relative min-w-0 cursor-pointer">
            <input
              type="radio"
              name="search-mode"
              className="peer sr-only"
              checked={checked}
              onChange={() => switchMode(option.id)}
            />
            <span className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full text-body-sm font-semibold
              transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2
              ${checked ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>
              <Icon aria-hidden className="size-4" />
              {option.label}
            </span>
          </label>
        )
      })}
    </div>
  )
}

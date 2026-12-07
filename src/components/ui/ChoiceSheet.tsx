import { Check, ChevronDown, Search, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { fold } from '../../utils/text'

interface ChoiceSheetProps<T extends string | number> {
  label: string
  title?: string
  description?: string
  summary?: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  highlighted?: boolean
  searchPlaceholder?: string
  icon?: ReactNode
  className?: string
}

/** One accessible chooser for sorting, radius, brands and route filters. */
export function ChoiceSheet<T extends string | number>({
  label, title = label, description, summary, value, options, onChange, highlighted, searchPlaceholder, icon, className = '',
}: ChoiceSheetProps<T>) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const id = useId()
  const current = options.find((option) => option.value === value)
  const shown = query.trim() ? options.filter((option) => fold(option.label).includes(fold(query))) : options

  useEffect(() => {
    const modal = ref.current
    const viewport = window.visualViewport
    if (!open || !modal || !viewport) return undefined
    const measure = () => {
      modal.style.setProperty('--choice-bottom', `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`)
      modal.style.setProperty('--choice-available', `${Math.max(120, viewport.height - 16)}px`)
    }
    measure()
    viewport.addEventListener('resize', measure)
    viewport.addEventListener('scroll', measure)
    return () => {
      viewport.removeEventListener('resize', measure)
      viewport.removeEventListener('scroll', measure)
    }
  }, [open])

  function reveal() {
    setQuery('')
    ref.current?.showModal()
    setOpen(true)
    titleRef.current?.focus()
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={summary ? `${label}: ${summary}` : current?.label === title ? label : `${label}: ${current?.label ?? title}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-body-sm font-semibold
          ${highlighted ? 'border-ink bg-ink text-surface' : 'border-line-strong bg-surface text-ink hover:bg-raised'} ${className}`}
        onClick={reveal}
      >
        {icon}
        <span className="min-w-0 truncate">{summary ?? current?.label ?? title}</span>
        <ChevronDown aria-hidden className="-mr-1 size-3.5 shrink-0 opacity-60" />
      </button>
      <dialog
        ref={ref}
        aria-labelledby={id}
        className="choice-dialog"
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          ref.current?.close()
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) ref.current?.close()
        }}
        onClose={() => {
          setOpen(false)
          trigger.current?.focus({ preventScroll: true })
        }}
      >
        <div className="choice-dialog-content">
          <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
            <h2 tabIndex={-1} ref={titleRef} id={id} className="text-heading font-semibold tracking-tight outline-none">{title}</h2>
            <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full bg-raised" aria-label="Cerrar"
              onClick={() => ref.current?.close()}>
              <X aria-hidden className="size-5" />
            </button>
          </div>
          {description ? <p className="px-4 pb-2 text-body-sm text-muted">{description}</p> : null}
          {searchPlaceholder ? (
            <label className="mx-4 mb-2 flex min-h-11 items-center gap-2 rounded-md border border-line-strong bg-raised px-3">
              <Search aria-hidden className="size-4 shrink-0 text-muted" />
              <input aria-label={searchPlaceholder} placeholder={searchPlaceholder} value={query} type="search"
                className="min-w-0 flex-1 bg-transparent py-2 text-body outline-none"
                onChange={(event) => setQuery(event.target.value)} />
            </label>
          ) : null}
          <ul className="scroll-area min-h-0 overflow-y-auto overscroll-contain px-3 pb-3">
            {shown.map((option) => (
              <li key={String(option.value)} className="border-b border-line last:border-0">
                <button type="button" aria-pressed={option.value === value}
                  className={`my-1 flex min-h-11 w-full items-center justify-between gap-2 rounded-sm px-3 py-2 text-left text-body
                    ${option.value === value ? 'bg-accent-soft font-semibold text-accent' : 'hover:bg-raised'}`}
                  onClick={() => {
                    onChange(option.value)
                    ref.current?.close()
                  }}>
                  <span>{option.label}</span>
                  {option.value === value ? <Check aria-hidden className="size-4 shrink-0" /> : null}
                </button>
              </li>
            ))}
            {shown.length === 0 ? <li className="px-3 py-4 text-body-sm text-muted">No hay coincidencias.</li> : null}
          </ul>
        </div>
      </dialog>
    </>
  )
}

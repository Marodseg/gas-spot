import type { ButtonHTMLAttributes } from 'react'

const base =
  'relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-body-sm font-semibold whitespace-nowrap transition-colors duration-150 select-none'
const idle = 'border border-line-strong bg-surface text-ink hover:bg-raised'
const active = 'border border-ink bg-ink text-surface'

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
}

/** Toggle chip when `active` is given (exposed as aria-pressed), plain action chip otherwise. */
export function Chip({ active: isActive, className = '', children, ...props }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={isActive}
      className={`${base} ${isActive ? active : idle} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

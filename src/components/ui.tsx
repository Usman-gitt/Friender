import type { ButtonHTMLAttributes, ReactNode } from 'react'
import clsx from 'clsx'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-brand text-white shadow-[0_10px_24px_-14px_rgba(74,122,158,0.8)] hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20',
  secondary:
    'border border-line bg-card text-ink hover:border-disabled hover:bg-input focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15',
  ghost: 'text-muted hover:bg-input hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15',
  danger:
    'border border-danger/30 bg-danger/5 text-danger hover:bg-danger/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-danger/15',
}

const SIZES: Record<Size, string> = {
  sm: 'h-9 rounded-xl px-3.5 text-xs font-semibold',
  md: 'h-11 rounded-2xl px-5 text-sm font-semibold',
  lg: 'h-13 rounded-2xl px-6 text-[15px] font-semibold',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  full?: boolean
  children: ReactNode
}

export function Button({
  variant = 'primary',
  size = 'md',
  full,
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={clsx(
        'press inline-flex select-none items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-40',
        VARIANTS[variant],
        SIZES[size],
        full && 'w-full',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export const inputClass =
  'w-full rounded-2xl border border-line bg-input px-4 py-3.5 text-sm text-ink outline-none transition placeholder:text-disabled focus:border-brand focus:bg-card focus:ring-4 focus:ring-brand/10'

export function Label({
  children,
  hint,
  htmlFor,
}: {
  children: ReactNode
  hint?: string
  htmlFor?: string
}) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <label
        htmlFor={htmlFor}
        className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted"
      >
        {children}
      </label>
      {hint ? <span className="text-[11px] text-disabled">{hint}</span> : null}
    </div>
  )
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string
  hint?: string
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div>
      <Label htmlFor={htmlFor} hint={hint}>
        {label}
      </Label>
      {children}
    </div>
  )
}

export function SectionHeader({
  title,
  action,
}: {
  title: string
  action?: ReactNode
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <h2 className="text-[13px] font-bold uppercase tracking-[0.18em] text-muted">{title}</h2>
      {action}
    </div>
  )
}

export function IconButton({
  label,
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={clsx(
        'press grid h-10 w-10 place-items-center rounded-full border border-line bg-card text-ink hover:border-disabled hover:bg-input',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export function Pill({
  children,
  className,
  tone = 'default',
}: {
  children: ReactNode
  className?: string
  tone?: 'default' | 'live' | 'warn'
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em]',
        tone === 'default' && 'border-line bg-badge text-muted',
        tone === 'live' && 'border-success/20 bg-success/10 text-success',
        tone === 'warn' && 'border-danger/20 bg-danger/10 text-danger',
        className,
      )}
    >
      {children}
    </span>
  )
}

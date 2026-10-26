import type { ReactNode } from 'react'
import { Button } from './ui'

export function EmptyState({
  emoji,
  title,
  description,
  actionLabel,
  onAction,
}: {
  emoji: string
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-2xl border border-line bg-input text-3xl">
        {emoji}
      </div>
      <h3 className="mt-4 text-[15px] font-bold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-[260px] text-[13px] leading-relaxed text-muted">
        {description}
      </p>
      {actionLabel && onAction ? (
        <Button size="sm" className="mt-5" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: ReactNode
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <header className="flex items-start justify-between gap-4">
      <div>
        <h1 className="text-[26px] font-extrabold leading-[1.1] tracking-tight text-ink">{title}</h1>
        {subtitle ? <p className="mt-1 text-[13px] text-muted">{subtitle}</p> : null}
      </div>
      {action}
    </header>
  )
}

import { useEffect, useRef, useState, type ComponentType } from 'react'
import { Check, Leaf, Moon, Palette, Sun } from 'lucide-react'
import clsx from 'clsx'
import { useApp, type Theme } from '../lib/store'

const OPTIONS: Array<{ id: Theme; label: string; hint: string; icon: ComponentType<{ className?: string }> }> = [
  { id: 'light', label: 'Light', hint: 'Airy blue', icon: Sun },
  { id: 'dark', label: 'Dark', hint: 'Night mode', icon: Moon },
  { id: 'friender', label: 'Friender', hint: 'Olive & cream', icon: Leaf },
]

export function ThemeSwitch({
  direction = 'down',
}: {
  direction?: 'down' | 'up'
}) {
  const { theme, setTheme } = useApp()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    function closeOutside(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Change theme"
        aria-expanded={open}
        title="Change theme"
        className="press grid h-10 w-10 place-items-center rounded-xl border border-line bg-card text-muted hover:border-disabled hover:bg-input hover:text-ink"
      >
        <Palette className="h-4 w-4" />
      </button>

      {open ? (
        <div
          className={clsx(
            'card absolute right-0 z-50 w-48 p-1.5 shadow-lg',
            direction === 'up' ? 'bottom-12' : 'top-12',
          )}
        >
          <p className="px-2.5 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">
            Appearance
          </p>
          {OPTIONS.map((option) => {
            const active = theme === option.id
            const Icon = option.icon
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => {
                  setTheme(option.id)
                  setOpen(false)
                }}
                className={clsx(
                  'press flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left',
                  active ? 'bg-brand/10' : 'hover:bg-input',
                )}
              >
                <Icon className={clsx('h-4 w-4 shrink-0', active ? 'text-brand' : 'text-muted')} />
                <span className="min-w-0 flex-1">
                  <span className={clsx('block text-[12px] font-bold', active ? 'text-brand' : 'text-ink')}>
                    {option.label}
                  </span>
                  <span className="block text-[10px] text-muted">{option.hint}</span>
                </span>
                {active ? <Check className="h-3.5 w-3.5 text-brand" /> : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

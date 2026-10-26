import { Check, X } from 'lucide-react'
import { useApp } from '../lib/store'

export function Toast() {
  const { toast } = useApp()
  if (!toast) return null

  return (
    <div
      key={toast.id}
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
    >
      <div className="animate-toast flex max-w-[420px] items-center gap-2.5 rounded-2xl border border-line bg-card px-4 py-3 shadow-[0_18px_45px_-18px_rgba(45,55,72,0.45)]">
        <span
          className={
            toast.tone === 'error'
              ? 'grid h-6 w-6 shrink-0 place-items-center rounded-full bg-danger/10 text-danger'
              : 'grid h-6 w-6 shrink-0 place-items-center rounded-full bg-success/10 text-success'
          }
        >
          {toast.tone === 'error' ? <X className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
        </span>
        <p className="text-[12.5px] font-medium leading-snug text-ink">{toast.message}</p>
      </div>
    </div>
  )
}

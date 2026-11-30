import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarClock, Loader2, Sparkles, X } from 'lucide-react'
import { api } from '../lib/api'
import { categoryById } from '../lib/categories'
import { formatPlanTime } from '../lib/format'
import { useApp } from '../lib/store'
import type { CrewderSuggestion } from '../lib/types'
import { Button } from './ui'

/** Shown after a completed event so every attendee can form or join a crew. */
export function CrewderPrompt() {
  const { me, plansVersion, notify } = useApp()
  const navigate = useNavigate()
  const [suggestion, setSuggestion] = useState<CrewderSuggestion | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!me) return
    let alive = true
    api
      .crewderSuggestions()
      .then((rows) => {
        if (alive) setSuggestion(rows[0] ?? null)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [me, plansVersion])

  if (!me || !suggestion) return null

  const category = categoryById(suggestion.categoryId)

  async function dismiss() {
    if (!suggestion || busy) return
    setBusy(true)
    try {
      await api.dismissCrewderSuggestion(suggestion.planId)
      setSuggestion(null)
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Could not save your choice',
        'error',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/40 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="crewder-prompt-title"
        className="card w-full max-w-md p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand">
              Event complete
            </p>
            <h2
              id="crewder-prompt-title"
              className="mt-1 flex items-center gap-2 text-[18px] font-extrabold leading-tight tracking-tight text-ink"
            >
              <Sparkles className="h-4 w-4 text-brand" />
              Keep the crew going?
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void dismiss()}
            aria-label="No thanks"
            title="No thanks"
            className="press grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-input text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-line bg-input p-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand/15 to-brand/5 text-xl ring-1 ring-line">
            {category.emoji}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-bold text-ink">{suggestion.title}</p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-[10.5px] text-muted">
              <CalendarClock className="h-3 w-3 text-brand" />
              {formatPlanTime(suggestion.startsAt)} · {suggestion.city}
            </p>
          </div>
        </div>

        <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
          You were at this event with other people. Start a CREWDER and invite them —
          every completed event your crew attends adds 250 rank points. We ask every
          five completed events.
        </p>

        <div className="mt-4 space-y-2">
          <Button
            full
            disabled={busy}
            onClick={() => {
              void dismiss()
              navigate('/crewder')
            }}
          >
            Create or join a CREWDER
          </Button>
          <Button
            full
            variant="secondary"
            disabled={busy}
            onClick={() => {
              void dismiss()
              navigate('/rankings')
            }}
          >
            See the rankings
          </Button>
          <button
            type="button"
            onClick={() => void dismiss()}
            disabled={busy}
            className="w-full py-1 text-center text-[10.5px] font-semibold text-muted hover:text-ink disabled:opacity-40"
          >
            {busy ? <Loader2 className="mx-auto h-3.5 w-3.5 animate-spin" /> : 'No thanks — ask me again after 5 more events'}
          </button>
        </div>
      </div>
    </div>
  )
}

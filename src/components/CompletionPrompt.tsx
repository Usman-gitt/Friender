import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarClock, Check, Clock, Loader2, X, XCircle } from 'lucide-react'
import { api } from '../lib/api'
import { formatPlanTime } from '../lib/format'
import { useApp } from '../lib/store'
import type { Plan, PlanOutcome } from '../lib/types'
import { Button } from './ui'

/**
 * Asks the host what happened to an event whose meeting time has passed.
 * It appears on its own so a busy host does not silently lose the credit for
 * an event (and so nobody else is credited for one that never happened).
 */
export function CompletionPrompt() {
  const { me, plansVersion, confirmPlanOutcome } = useApp()
  const navigate = useNavigate()

  const [plan, setPlan] = useState<Plan | null>(null)
  const [busy, setBusy] = useState<PlanOutcome | null>(null)
  const [dismissedId, setDismissedId] = useState<string | null>(null)

  useEffect(() => {
    if (!me) return
    let alive = true

    function check() {
      api
        .planPrompt()
        .then((next) => {
          if (alive) setPlan(next)
        })
        .catch(() => {
          // A failed check-in is not worth interrupting anyone over.
        })
    }

    check()
    // Meeting times pass while the app is open, so look again periodically.
    const timer = window.setInterval(check, 60_000)

    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [me, plansVersion])

  useEffect(() => {
    if (!plan) return
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setDismissedId(plan?.id ?? null)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [plan])

  if (!me || !plan || dismissedId === plan.id) return null

  async function answer(outcome: PlanOutcome) {
    if (!plan || busy) return
    setBusy(outcome)
    const ok = await confirmPlanOutcome(plan.id, outcome)
    setBusy(null)
    if (ok) setPlan(null)
  }

  function openInPlans() {
    if (!plan) return
    setDismissedId(plan.id)
    navigate('/plans', {
      state: { tab: 'hosting', highlightPlanId: plan.id },
    })
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/40 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="completion-prompt-title"
        className="card w-full max-w-md p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand">
              Host check-in
            </p>
            <h2
              id="completion-prompt-title"
              className="mt-1 text-[18px] font-extrabold leading-tight tracking-tight text-ink"
            >
              Did this event happen?
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setDismissedId(plan.id)}
            aria-label="Ask me later"
            title="Ask me later"
            className="press grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-input text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 rounded-xl border border-line bg-input p-3">
          <p className="text-[13px] font-bold text-ink">{plan.title}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted">
            <CalendarClock className="h-3 w-3 text-brand" />
            {formatPlanTime(plan.startsAt)}
            <span className="text-disabled">·</span>
            {plan.city}
            <span className="text-disabled">·</span>
            {plan.memberCount} joined
          </p>
        </div>

        <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
          Confirming gives everyone who joined credit for the event. “Still on”
          hides this question for 24 hours.
        </p>

        <div className="mt-4 space-y-2">
          <Button
            full
            onClick={() => void answer('completed')}
            disabled={busy !== null}
          >
            {busy === 'completed' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            It happened — mark completed
          </Button>

          <div className="flex gap-2">
            <Button
              variant="secondary"
              full
              onClick={() => void answer('ongoing')}
              disabled={busy !== null}
            >
              {busy === 'ongoing' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Clock className="h-3.5 w-3.5" />
              )}
              Still on
            </Button>
            <Button
              variant="danger"
              full
              onClick={() => void answer('cancelled')}
              disabled={busy !== null}
            >
              {busy === 'cancelled' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <XCircle className="h-3.5 w-3.5" />
              )}
              Cancelled
            </Button>
          </div>
        </div>

        <button
          type="button"
          onClick={openInPlans}
          className="mt-3 w-full text-center text-[10.5px] font-semibold text-brand hover:underline"
        >
          Open it in Your plans
        </button>
      </div>
    </div>
  )
}

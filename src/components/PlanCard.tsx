import { useState, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, Clock, MapPin, Users } from 'lucide-react'
import clsx from 'clsx'
import type { Plan, PlanOutcome } from '../lib/types'
import { categoryById } from '../lib/categories'
import { formatDistance, formatDuration, formatPlanTime } from '../lib/format'
import { useApp } from '../lib/store'
import { Avatar, AvatarStack } from './Avatar'

export function PlanCard({
  plan,
  hostActions = false,
  highlight = false,
}: {
  plan: Plan
  /** Show the "did this happen?" controls for a started, unconfirmed event. */
  hostActions?: boolean
  highlight?: boolean
}) {
  const navigate = useNavigate()
  const { joinPlan, leavePlan, confirmPlanOutcome } = useApp()
  const [busy, setBusy] = useState(false)
  const [outcomeBusy, setOutcomeBusy] = useState<PlanOutcome | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)

  const category = categoryById(plan.categoryId)
  const fillPct = Math.min(100, Math.round((plan.memberCount / plan.maxPeople) * 100))
  const waiting = plan.joined || plan.requestPending

  async function toggleJoin(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation()
    if (busy || plan.hosting) return
    setBusy(true)
    if (waiting) await leavePlan(plan.id, plan.requestPending)
    else await joinPlan(plan.id)
    setBusy(false)
  }

  async function answerOutcome(outcome: PlanOutcome) {
    if (outcomeBusy) return
    setOutcomeBusy(outcome)
    await confirmPlanOutcome(plan.id, outcome)
    setOutcomeBusy(null)
    setConfirmCancel(false)
  }

  return (
    <article
      id={`plan-${plan.id}`}
      onClick={() => navigate(`/plan/${plan.id}`)}
      className={clsx(
        'card card-interactive press group relative cursor-pointer overflow-hidden p-4',
        highlight && 'ring-2 ring-brand ring-offset-2 ring-offset-bg',
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-10 blur-2xl"
        style={{ background: category.hex }}
      />

      <div className="relative flex items-start gap-3">
        <div
          className={clsx(
            'grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-[22px] ring-1 ring-line',
            category.tile,
          )}
        >
          {category.emoji}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em]">
            <span className={category.text}>{category.label}</span>
            <span className="text-disabled">·</span>
            <span className="truncate font-semibold normal-case tracking-normal text-muted">
              {formatPlanTime(plan.startsAt)}
            </span>
          </div>

          <h3 className="mt-1 line-clamp-1 text-[15px] font-bold leading-snug text-ink">
            {plan.title}
          </h3>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted">
            <Link
              to={`/user/${plan.hostId}`}
              onClick={(event) => event.stopPropagation()}
              className="press inline-flex items-center gap-1 rounded-md hover:text-ink"
            >
              <Avatar user={plan.host} size="xs" className="h-4 w-4 text-[9px]" />
              {plan.host.displayName}
            </Link>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              {plan.city} · {formatDistance(plan.distanceM)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3 w-3" />
              {plan.memberCount}/{plan.maxPeople}
            </span>
            <span>{formatDuration(plan.durationMin)}</span>
          </div>
        </div>
      </div>

      <div className="relative mt-3.5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <AvatarStack users={plan.membersPreview} max={3} />
          <span
            className={clsx(
              'truncate text-[11px] font-medium',
              plan.spotsLeft > 0 && plan.spotsLeft <= 2
                ? 'text-danger'
                : plan.isFull
                  ? 'text-danger'
                  : 'text-muted',
            )}
          >
            {plan.isFull
              ? 'Full house'
              : plan.spotsLeft <= 2
                ? `${plan.spotsLeft} spot${plan.spotsLeft === 1 ? '' : 's'} left`
                : `${plan.memberCount} going`}
          </span>
        </div>

        {plan.hosting ? (
          <div className="flex items-center gap-1.5">
            {plan.pendingCount > 0 ? (
              <span className="rounded-xl border border-brand/25 bg-brand/10 px-2.5 py-2 text-[10.5px] font-bold text-brand">
                {plan.pendingCount} asked
              </span>
            ) : null}
            <span className="rounded-xl border border-success/20 bg-success/10 px-3 py-2 text-[11px] font-bold text-success">
              You host
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={toggleJoin}
            disabled={busy || (plan.isFull && !waiting)}
            className={clsx(
              'press inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-bold disabled:opacity-50',
              plan.joined
                ? 'border border-success/25 bg-success/10 text-success'
                : plan.requestPending
                  ? 'border border-brand/25 bg-brand/10 text-brand'
                  : plan.isFull
                    ? 'border border-danger/20 bg-danger/5 text-danger'
                    : 'bg-brand text-white shadow-[0_8px_22px_-12px_rgba(74,122,158,0.9)] hover:bg-brand-hover',
            )}
          >
            {plan.joined ? (
              <>
                <Check className="h-3.5 w-3.5" /> Joined
              </>
            ) : plan.requestPending ? (
              <>
                <Clock className="h-3.5 w-3.5" /> Requested
              </>
            ) : plan.isFull ? (
              'Full'
            ) : plan.joinPolicy === 'approval' ? (
              'Ask to join'
            ) : (
              'Join'
            )}
          </button>
        )}
      </div>

      <div className="relative mt-3 h-1 overflow-hidden rounded-full bg-input">
        <div
          className={clsx(
            'h-full rounded-full transition-[width] duration-500',
            plan.isFull ? 'bg-danger' : 'bg-brand',
          )}
          style={{ width: `${fillPct}%` }}
        />
      </div>

      {hostActions && plan.hosting && plan.hasStarted ? (
        <div
          className="relative mt-3 rounded-xl border border-brand/25 bg-brand/5 p-2.5"
          onClick={(event) => event.stopPropagation()}
        >
          <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-brand">
            Did this event happen?
          </p>

          {confirmCancel ? (
            <div className="mt-2 flex gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="press flex-1 rounded-lg border border-line bg-card px-2 py-1.5 text-[10.5px] font-bold text-ink hover:border-disabled"
              >
                Keep event
              </button>
              <button
                type="button"
                onClick={() => void answerOutcome('cancelled')}
                disabled={outcomeBusy !== null}
                className="press flex-1 rounded-lg border border-danger/30 bg-danger/10 px-2 py-1.5 text-[10.5px] font-bold text-danger disabled:opacity-50"
              >
                {outcomeBusy === 'cancelled' ? 'Cancelling…' : 'Yes, cancelled'}
              </button>
            </div>
          ) : (
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void answerOutcome('completed')}
                disabled={outcomeBusy !== null}
                className="press rounded-lg bg-brand px-2.5 py-1.5 text-[10.5px] font-bold text-white hover:bg-brand-hover disabled:opacity-50"
              >
                {outcomeBusy === 'completed' ? 'Saving…' : 'Completed'}
              </button>
              <button
                type="button"
                onClick={() => void answerOutcome('ongoing')}
                disabled={outcomeBusy !== null}
                className="press rounded-lg border border-line bg-card px-2.5 py-1.5 text-[10.5px] font-bold text-ink hover:border-disabled disabled:opacity-50"
              >
                {outcomeBusy === 'ongoing' ? 'Saving…' : 'Still on'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                disabled={outcomeBusy !== null}
                className="press rounded-lg border border-danger/25 bg-danger/5 px-2.5 py-1.5 text-[10.5px] font-bold text-danger hover:bg-danger/10 disabled:opacity-50"
              >
                Cancelled
              </button>
            </div>
          )}
        </div>
      ) : null}
    </article>
  )
}

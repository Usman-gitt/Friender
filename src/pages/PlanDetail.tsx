import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarClock, Check, Clock, MapPin, Navigation } from 'lucide-react'
import clsx from 'clsx'
import { Avatar } from '../components/Avatar'
import { Button, IconButton, Pill } from '../components/ui'
import { EmptyState } from '../components/EmptyState'
import { ApiError, api } from '../lib/api'
import { categoryById } from '../lib/categories'
import { formatDistance, formatDuration, formatPlanTime, formatRelative } from '../lib/format'
import { useApp } from '../lib/store'
import type { PlanDetail as PlanDetailData } from '../lib/types'

export function PlanDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { me, plansVersion, joinPlan, leavePlan, cancelPlan, notify } = useApp()

  const [plan, setPlan] = useState<PlanDetailData | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)

  useEffect(() => {
    if (!id) return
    let alive = true

    api
      .plan(id)
      .then((next) => {
        if (!alive) return
        setPlan(next)
        setNotFound(false)
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (!alive) return
        const missing = error instanceof ApiError && error.status === 404
        setNotFound(missing)
        setLoading(false)
        if (!missing) {
          notify(error instanceof Error ? error.message : 'Could not load this plan', 'error')
        }
      })

    return () => {
      alive = false
    }
  }, [id, plansVersion, notify])

  if (loading && !plan) {
    return (
      <div className="mx-auto max-w-2xl animate-pulse">
        <div className="h-10 w-10 rounded-full bg-input" />
        <div className="card mt-4 space-y-3 p-5">
          <div className="h-14 w-14 rounded-2xl bg-input" />
          <div className="h-6 w-3/4 rounded-full bg-input" />
          <div className="h-3 w-1/3 rounded-full bg-input" />
        </div>
        <div className="card mt-4 h-40" />
      </div>
    )
  }

  if (notFound || !plan) {
    return (
      <div className="mx-auto max-w-2xl">
        <IconButton label="Back" onClick={() => navigate('/')}>
          <ArrowLeft className="h-4 w-4" />
        </IconButton>
        <div className="mt-6">
          <EmptyState
            emoji="🌑"
            title="Plan not found"
            description="It may have been cancelled, or the link is wrong."
            actionLabel="Back to discover"
            onAction={() => navigate('/')}
          />
        </div>
      </div>
    )
  }

  const category = categoryById(plan.categoryId)
  const fillPct = Math.min(100, Math.round((plan.memberCount / plan.maxPeople) * 100))

  async function handleJoin() {
    if (!plan || busy) return
    setBusy(true)
    await joinPlan(plan.id)
    setBusy(false)
  }

  async function handleLeave() {
    if (!plan || busy) return
    setBusy(true)
    await leavePlan(plan.id)
    setBusy(false)
  }

  async function handleCancel() {
    if (!plan || busy) return
    setBusy(true)
    const ok = await cancelPlan(plan.id)
    setBusy(false)
    if (ok) navigate('/plans')
  }

  const info = [
    { icon: CalendarClock, label: 'Starts', value: formatPlanTime(plan.startsAt) },
    { icon: Clock, label: 'Duration', value: formatDuration(plan.durationMin) },
    { icon: MapPin, label: 'Meeting spot', value: plan.placeLabel },
    { icon: Navigation, label: 'From you', value: formatDistance(plan.distanceM) },
  ]

  return (
    <div className="mx-auto max-w-2xl">
      <header className="flex items-center justify-between gap-3">
        <IconButton label="Back" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </IconButton>
        <Pill>{formatRelative(plan.startsAt)}</Pill>
      </header>

      <section className="card mt-4 overflow-hidden">
        <div
          className="p-5"
          style={{
            background: `radial-gradient(120% 100% at 20% 0%, ${category.hex}2e, transparent 70%)`,
          }}
        >
          <div className="flex items-start gap-3">
            <div
              className={clsx(
                'grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-2xl ring-1 ring-line',
                category.tile,
              )}
            >
              {category.emoji}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={clsx(
                    'text-[10px] font-bold uppercase tracking-[0.18em]',
                    category.text,
                  )}
                >
                  {category.label}
                </span>
                {plan.joined && !plan.hosting ? (
                  <Pill tone="live">
                    <Check className="h-3 w-3" /> joined
                  </Pill>
                ) : null}
                {plan.hosting ? <Pill tone="live">you host</Pill> : null}
                {plan.status === 'full' ? <Pill tone="warn">full</Pill> : null}
              </div>
              <h1 className="mt-1.5 text-[26px] font-extrabold leading-[1.12] tracking-tight text-ink">
                {plan.title}
              </h1>
            </div>
          </div>

          <div className="mt-5 flex items-center gap-2.5">
            <Avatar user={plan.host} size="sm" />
            <div className="text-[12px]">
              <p className="font-semibold text-ink">
                {plan.hosting ? 'Hosted by you' : `Hosted by ${plan.host.displayName}`}
              </p>
              <p className="text-[10.5px] text-muted">@{plan.host.handle}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-px border-t border-line bg-line">
          {info.map((row) => (
            <div key={row.label} className="bg-card p-4">
              <div className="flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted">
                <row.icon className="h-3 w-3 text-brand" />
                {row.label}
              </div>
              <p className="mt-1.5 line-clamp-2 text-[12.5px] font-semibold leading-snug text-ink">
                {row.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {plan.description ? (
        <section className="card mt-4 p-5">
          <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
            What to expect
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-ink">{plan.description}</p>
        </section>
      ) : null}

      <section className="card mt-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
            Who’s going
          </h2>
          <span className="text-[11px] font-semibold text-muted">
            {plan.memberCount}/{plan.maxPeople}
          </span>
        </div>

        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-input">
          <div
            className={clsx('h-full rounded-full', plan.isFull ? 'bg-danger' : 'bg-brand')}
            style={{ width: `${fillPct}%` }}
          />
        </div>

        <p className={clsx('mt-2 text-[11px]', plan.isFull ? 'text-danger' : 'text-muted')}>
          {plan.isFull
            ? 'This group is full.'
            : `${plan.spotsLeft} spot${plan.spotsLeft === 1 ? '' : 's'} left`}
        </p>

        <ul className="mt-3 space-y-2.5">
          {plan.members.map((member) => (
            <li key={member.id} className="flex items-center gap-2.5">
              <Avatar user={member} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold text-ink">
                  {member.id === me?.id ? `${member.displayName} (you)` : member.displayName}
                </p>
                <p className="text-[10.5px] text-muted">@{member.handle}</p>
              </div>
              {member.role === 'host' ? (
                <span className="rounded-full border border-brand/25 bg-brand/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-brand">
                  host
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-5">
        {plan.hosting ? (
          confirmCancel ? (
            <div className="flex gap-2">
              <Button variant="secondary" full onClick={() => setConfirmCancel(false)}>
                Keep plan
              </Button>
              <Button variant="danger" full onClick={handleCancel} disabled={busy}>
                Yes, cancel
              </Button>
            </div>
          ) : (
            <Button variant="danger" full size="lg" onClick={() => setConfirmCancel(true)}>
              Cancel plan
            </Button>
          )
        ) : plan.joined ? (
          <Button variant="secondary" full size="lg" onClick={handleLeave} disabled={busy}>
            <Check className="h-4 w-4 text-success" /> You’re going — tap to leave
          </Button>
        ) : (
          <Button
            full
            size="lg"
            variant={plan.isFull ? 'danger' : 'primary'}
            onClick={handleJoin}
            disabled={plan.isFull || busy}
          >
            {plan.isFull
              ? 'Group is full'
              : `Join · ${plan.spotsLeft} spot${plan.spotsLeft === 1 ? '' : 's'} left`}
          </Button>
        )}
      </div>
    </div>
  )
}

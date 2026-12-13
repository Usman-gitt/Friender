import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarClock,
  Check,
  Clock,
  Loader2,
  Lock,
  MapPin,
  MessagesSquare,
  Navigation,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import { Avatar } from '../components/Avatar'
import { InviteFriends } from '../components/InviteFriends'
import { PlanChat } from '../components/PlanChat'
import { PlanLocationMap } from '../components/LocationMap'
import { PlanPhotoGallery } from '../components/PlanPhotoGallery'
import { Button, IconButton, Pill } from '../components/ui'
import { EmptyState } from '../components/EmptyState'
import { ApiError, api } from '../lib/api'
import { categoryById } from '../lib/categories'
import { formatDistance, formatDuration, formatPlanTime, formatRelative } from '../lib/format'
import { useApp } from '../lib/store'
import type { PlanDetail as PlanDetailData } from '../lib/types'

/** Compact "how long ago" label for host join requests. */
function askedAgo(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (!Number.isFinite(mins) || mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  return `${days}d ago`
}

export function PlanDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const {
    me,
    plansVersion,
    joinPlan,
    leavePlan,
    decideJoinRequest,
    cancelPlan,
    confirmPlanOutcome,
    notify,
  } = useApp()

  const [plan, setPlan] = useState<PlanDetailData | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [busy, setBusy] = useState(false)
  const [requestBusy, setRequestBusy] = useState<string | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)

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
  const exact = plan.locationLevel === 'exact'
  const approximate = plan.locationLevel === 'approximate'
  const cityLine = [plan.city, plan.country].filter(Boolean).join(', ')
  const canSeeMap = exact || approximate

  async function handleJoin() {
    if (!plan || busy) return
    setBusy(true)
    await joinPlan(plan.id)
    setBusy(false)
  }

  async function handleLeave() {
    if (!plan || busy) return
    setBusy(true)
    await leavePlan(plan.id, plan.requestPending)
    setBusy(false)
  }

  async function handleCancel() {
    if (!plan || busy) return
    setBusy(true)
    const ok = await cancelPlan(plan.id)
    setBusy(false)
    if (ok) navigate('/plans')
  }

  async function handleDecision(userId: string, action: 'approve' | 'decline') {
    if (!plan || requestBusy) return
    setRequestBusy(userId)
    await decideJoinRequest(plan.id, userId, action)
    setRequestBusy(null)
  }

  async function handleOutcome(outcome: 'completed' | 'ongoing') {
    if (!plan || busy) return
    setBusy(true)
    const ok = await confirmPlanOutcome(plan.id, outcome)
    if (ok && outcome === 'completed') {
      setPlan({ ...plan, status: 'completed', needsOutcome: false, hasStarted: false })
    } else if (ok) {
      setPlan({ ...plan, needsOutcome: false })
    }
    setBusy(false)
  }

  const whereLabel = exact ? plan.placeLabel || cityLine : approximate ? plan.areaLabel || cityLine : cityLine

  const info = [
    { icon: CalendarClock, label: 'Starts', value: formatPlanTime(plan.startsAt) },
    { icon: Clock, label: 'Duration', value: formatDuration(plan.durationMin) },
    {
      icon: MapPin,
      label: exact ? 'Meeting spot' : approximate ? 'Approx. area' : 'City',
      value: whereLabel,
    },
    { icon: Navigation, label: 'From you', value: formatDistance(plan.distanceM) },
  ]

  return (
    <div className="mx-auto max-w-2xl">
      <header className="flex items-center justify-between gap-3">
        <IconButton label="Back" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </IconButton>
        <div className="flex items-center gap-2">
          {plan.requestPending ? (
            <Pill>
              <Clock className="h-3 w-3" /> request sent
            </Pill>
          ) : null}
          <Pill>{formatRelative(plan.startsAt)}</Pill>
        </div>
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
            <Link
              to={`/user/${plan.hostId}`}
              className="press flex min-w-0 items-center gap-2.5 rounded-xl hover:bg-input/60"
            >
              <Avatar user={plan.host} size="sm" />
              <div className="min-w-0 text-[12px]">
                <p className="truncate font-semibold text-ink">
                  {plan.hosting ? 'Hosted by you' : `Hosted by ${plan.host.displayName}`}
                </p>
                <p className="text-[10.5px] text-muted">@{plan.host.handle}</p>
              </div>
            </Link>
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

      <PlanPhotoGallery
        planId={plan.id}
        photos={plan.photos}
        canManage={plan.hosting}
        onChanged={(photos) => setPlan((prev) => (prev ? { ...prev, photos } : prev))}
      />

      <section className="card mt-4 overflow-hidden">
        <div className="flex items-center justify-between gap-3 p-5 pb-3">
          <div>
            <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
              {exact ? 'Exact meeting point' : approximate ? 'Approximate area' : 'Location'}
            </h2>
            <p className="mt-1 text-[13.5px] font-bold text-ink">{cityLine}</p>
          </div>
          <span
            className={clsx(
              'shrink-0 rounded-full border px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wider',
              exact
                ? 'border-brand/25 bg-brand/10 text-brand'
                : 'border-line bg-badge text-muted',
            )}
          >
            {exact ? 'private to you' : approximate ? 'approximate' : 'city only'}
          </span>
        </div>

        {canSeeMap && plan.lat !== null && plan.lng !== null ? (
          <div className="px-5 pb-3">
            <PlanLocationMap
              point={{ lat: plan.lat, lng: plan.lng }}
              level={exact ? 'exact' : 'approximate'}
            />
          </div>
        ) : null}

        <div className="space-y-2 px-5 pb-5">
          {exact ? (
            <>
              {plan.placeLabel ? (
                <p className="flex items-start gap-2 text-[12px] font-semibold leading-relaxed text-ink">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                  {plan.placeLabel}
                </p>
              ) : null}
              {plan.address ? (
                <p className="text-[11.5px] leading-relaxed text-muted">{plan.address}</p>
              ) : null}
              <p className="flex items-start gap-2 text-[11px] leading-relaxed text-muted">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                Only you can see this exact point. Accepted members see a nearby approximate
                area instead.
              </p>
            </>
          ) : approximate ? (
            <>
              <p className="flex items-start gap-2 text-[12px] font-semibold leading-relaxed text-ink">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                Around {plan.areaLabel || plan.city}
              </p>
              <p className="text-[11px] leading-relaxed text-muted">
                The pin is approximate. {plan.host.displayName} keeps the exact meeting point
                private and will share it with the group.
              </p>
            </>
          ) : (
            <>
              <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                {plan.joinPolicy === 'approval'
                  ? 'Ask to join. After the host accepts you, you will see the approximate area.'
                  : 'Join this plan to see the approximate area.'}{' '}
                The exact meeting point stays private.
              </p>
              <p className="text-[11px] text-muted">
                Full address is hidden until {plan.host.displayName} accepts you.
              </p>
            </>
          )}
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
              <Link
                to={`/user/${member.id}`}
                className="press flex min-w-0 flex-1 items-center gap-2.5 rounded-xl hover:bg-input/60"
              >
                <Avatar user={member} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-ink">
                    {member.id === me?.id ? `${member.displayName} (you)` : member.displayName}
                  </p>
                  <p className="text-[10.5px] text-muted">@{member.handle}</p>
                </div>
              </Link>
              {member.role === 'host' ? (
                <span className="rounded-full border border-brand/25 bg-brand/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-brand">
                  host
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {(plan.hosting || plan.joined) &&
      (plan.status === 'open' || plan.status === 'full') ? (
        <section className="card mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
              <UserPlus className="h-3.5 w-3.5 text-brand" />
              Invite friends
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Send this plan to a friend as a private message with a plan card.
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setInviteOpen(true)}>
            <UserPlus className="h-3.5 w-3.5" /> Invite
          </Button>
        </section>
      ) : null}

      {plan.joined || plan.hosting ? (
        <PlanChat key={plan.id} plan={plan} />
      ) : (
        <section className="card mt-4 p-5">
          <h2 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
            <MessagesSquare className="h-3.5 w-3.5 text-brand" />
            Group chat
          </h2>
          <p className="mt-2 flex items-start gap-2 text-[11.5px] leading-relaxed text-muted">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
            {plan.requestPending
              ? 'Your request is pending. The group chat opens as soon as the host accepts you.'
              : 'Join this plan to open the group chat. Every member shares one room — there are no private messages.'}
          </p>
        </section>
      )}

      {plan.hosting && plan.joinPolicy === 'approval' ? (
        <section className="card mt-4 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
              <UserCheck className="h-3.5 w-3.5 text-brand" />
              People asked to join
            </h2>
            <span className="text-[11px] font-semibold text-muted">
              {plan.pendingCount} waiting
            </span>
          </div>

          {plan.joinRequests.length === 0 ? (
            <p className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-input p-3 text-[11.5px] leading-relaxed text-muted">
              <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
              Nobody has asked yet. Requests show up here so you can accept or decline them
              before anyone sees the area.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {plan.joinRequests.map((request) => (
                <li
                  key={request.id}
                  className="rounded-xl border border-line bg-input p-3"
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar user={request} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold text-ink">
                        {request.displayName}
                      </p>
                      <p className="text-[10.5px] text-muted">
                        @{request.handle}
                        {request.joinedAt ? ` · asked ${askedAgo(request.joinedAt)}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <Button
                      size="sm"
                      full
                      onClick={() => handleDecision(request.id, 'approve')}
                      disabled={requestBusy !== null || plan.isFull}
                    >
                      {requestBusy === request.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <>
                          <Check className="h-3.5 w-3.5" /> Accept
                        </>
                      )}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      full
                      onClick={() => handleDecision(request.id, 'decline')}
                      disabled={requestBusy !== null}
                    >
                      <X className="h-3.5 w-3.5" /> Decline
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {plan.hosting && plan.hasStarted ? (
        <section className="card mt-4 border-brand/25 p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand">
            Host check-in
          </p>
          <p className="mt-1 text-[13px] font-bold text-ink">Did this event happen?</p>
          <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
            Confirming as completed gives everyone who joined credit. “Still on”
            hides the question for 24 hours.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void handleOutcome('completed')} disabled={busy}>
              <Check className="h-3.5 w-3.5" /> It happened
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleOutcome('ongoing')}
              disabled={busy}
            >
              <Clock className="h-3.5 w-3.5" /> Still on
            </Button>
          </div>
        </section>
      ) : null}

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
        ) : plan.requestPending ? (
          <Button variant="secondary" full size="lg" onClick={handleLeave} disabled={busy}>
            <Clock className="h-4 w-4 text-brand" /> Request sent — tap to cancel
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
              : plan.joinPolicy === 'approval'
                ? `Ask to join · ${plan.spotsLeft} spot${plan.spotsLeft === 1 ? '' : 's'} left`
                : `Join · ${plan.spotsLeft} spot${plan.spotsLeft === 1 ? '' : 's'} left`}
          </Button>
        )}
        {!plan.hosting && !plan.joined ? (
          <p className="mt-2 text-center text-[11px] text-disabled">
            {plan.joinPolicy === 'approval'
              ? 'The host reviews each request before sharing the approximate area.'
              : 'Joining shows you the approximate area — never the exact pin.'}
          </p>
        ) : null}
      </div>

      {inviteOpen ? (
        <InviteFriends plan={plan} onClose={() => setInviteOpen(false)} />
      ) : null}
    </div>
  )
}

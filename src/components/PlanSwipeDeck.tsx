import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Heart,
  MapPin,
  RotateCcw,
  Undo2,
  Users,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import { categoryById } from '../lib/categories'
import { formatDistance, formatDuration, formatPlanTime } from '../lib/format'
import { useApp } from '../lib/store'
import type { CategoryId, Plan } from '../lib/types'
import { Avatar, AvatarStack } from './Avatar'

interface SavedPlan {
  id: string
  title: string
  categoryId: CategoryId
  city: string
  startsAt: string
  hostName: string
}

type SwipeDir = 'left' | 'right'

const SWIPE_THRESHOLD = 110
const FLY_DISTANCE = 720

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function PlanSwipeDeck({ plans }: { plans: Plan[] }) {
  const { me, notify } = useApp()
  const navigate = useNavigate()

  const userId = me?.id ?? 'guest'
  const savedKey = `friender.swipe.v1.${userId}.saved`
  const skippedKey = `friender.swipe.v1.${userId}.skipped`

  const [saved, setSaved] = useState<SavedPlan[]>(() => readStored(savedKey, []))
  const [skipped, setSkipped] = useState<string[]>(() => readStored(skippedKey, []))
  const [history, setHistory] = useState<{ id: string; dir: SwipeDir }[]>([])
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false })
  const [leaving, setLeaving] = useState<SwipeDir | null>(null)
  const [showSaved, setShowSaved] = useState(false)

  const startRef = useRef<{ x: number; y: number } | null>(null)
  const draggedRef = useRef(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    window.localStorage.setItem(savedKey, JSON.stringify(saved))
  }, [saved, savedKey])

  useEffect(() => {
    window.localStorage.setItem(skippedKey, JSON.stringify(skipped))
  }, [skipped, skippedKey])

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const acted = useMemo(
    () => new Set<string>([...saved.map((item) => item.id), ...skipped]),
    [saved, skipped],
  )
  const deck = useMemo(
    () => plans.filter((plan) => !acted.has(plan.id)),
    [plans, acted],
  )
  const top = deck[0]

  const commit = useCallback(
    (dir: SwipeDir) => {
      if (!top) return
      const plan = top
      if (dir === 'right') {
        setSaved((prev) => [
          {
            id: plan.id,
            title: plan.title,
            categoryId: plan.categoryId,
            city: plan.city,
            startsAt: plan.startsAt,
            hostName: plan.host.displayName,
          },
          ...prev.filter((item) => item.id !== plan.id),
        ])
        notify(`Saved “${plan.title}” to your favourites`)
      } else {
        setSkipped((prev) => (prev.includes(plan.id) ? prev : [...prev, plan.id]))
      }
      setHistory((prev) => [...prev, { id: plan.id, dir }])
      setDrag({ x: 0, y: 0, active: false })
      setLeaving(null)
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    },
    [top, notify],
  )

  const fly = useCallback(
    (dir: SwipeDir) => {
      if (!top || leaving) return
      setLeaving(dir)
      setDrag({
        x: dir === 'right' ? FLY_DISTANCE : -FLY_DISTANCE,
        y: 0,
        active: false,
      })
      timerRef.current = window.setTimeout(() => commit(dir), 220)
    },
    [top, leaving, commit],
  )

  const undo = useCallback(() => {
    const last = history[history.length - 1]
    if (!last) return
    if (last.dir === 'right') {
      setSaved((prev) => prev.filter((item) => item.id !== last.id))
    } else {
      setSkipped((prev) => prev.filter((id) => id !== last.id))
    }
    setHistory((prev) => prev.slice(0, -1))
    setLeaving(null)
    setDrag({ x: 0, y: 0, active: false })
  }, [history])

  const resetDeck = useCallback(() => {
    setSkipped([])
    setHistory([])
    setLeaving(null)
    setDrag({ x: 0, y: 0, active: false })
  }, [])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (
        target &&
        ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)
      ) {
        return
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        fly('right')
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        fly('left')
      } else if (event.key === 'Backspace') {
        event.preventDefault()
        undo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [fly, undo])

  function removeSaved(id: string) {
    setSaved((prev) => prev.filter((item) => item.id !== id))
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!top || leaving) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    startRef.current = { x: event.clientX, y: event.clientY }
    draggedRef.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag({ x: 0, y: 0, active: true })
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const start = startRef.current
    if (!start) return
    const x = event.clientX - start.x
    const y = event.clientY - start.y
    if (Math.abs(x) > 8) draggedRef.current = true
    setDrag({ x, y, active: true })
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const start = startRef.current
    if (!start) return
    startRef.current = null
    const dx = event.clientX - start.x
    if (dx > SWIPE_THRESHOLD) fly('right')
    else if (dx < -SWIPE_THRESHOLD) fly('left')
    else setDrag({ x: 0, y: 0, active: false })
  }

  function onPointerCancel() {
    startRef.current = null
    setDrag({ x: 0, y: 0, active: false })
  }

  const rotate = Math.max(-18, Math.min(18, drag.x / 16))
  const saveOpacity = Math.min(1, Math.max(0, drag.x) / SWIPE_THRESHOLD)
  const passOpacity = Math.min(1, Math.max(0, -drag.x) / SWIPE_THRESHOLD)

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11.5px] text-muted">
          Swipe right to save · left to pass · tap to open
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={undo}
            disabled={history.length === 0}
            className="press inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-[10.5px] font-bold text-muted hover:border-disabled hover:text-ink disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo
          </button>
          <button
            type="button"
            onClick={() => setShowSaved((value) => !value)}
            className={clsx(
              'press inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[10.5px] font-bold',
              showSaved
                ? 'border-brand/40 bg-brand/10 text-brand'
                : 'border-line bg-card text-muted hover:border-disabled hover:text-ink',
            )}
          >
            <Heart className="h-3.5 w-3.5" />
            Saved {saved.length > 0 ? `(${saved.length})` : ''}
          </button>
        </div>
      </div>

      {showSaved ? (
        <div className="mx-auto mt-3 w-full max-w-md space-y-2">
          {saved.length === 0 ? (
            <div className="card p-4 text-center">
              <p className="text-[12.5px] font-bold text-ink">
                No favourites yet
              </p>
              <p className="mt-1 text-[11.5px] text-muted">
                Swipe a plan to the right (or tap the heart) and it lands here.
              </p>
            </div>
          ) : (
            saved.map((item) => {
              const category = categoryById(item.categoryId)
              return (
                <div key={item.id} className="card flex items-center gap-3 p-3">
                  <span
                    className={clsx(
                      'grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-[16px] ring-1 ring-line',
                      category.tile,
                    )}
                  >
                    {category.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-bold text-ink">
                      {item.title}
                    </p>
                    <p className="truncate text-[10.5px] text-muted">
                      {formatPlanTime(item.startsAt)} · {item.city} ·{' '}
                      {item.hostName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/plan/${item.id}`)}
                    className="press inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand px-2.5 py-1.5 text-[10.5px] font-bold text-white hover:bg-brand-hover"
                  >
                    Open
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSaved(item.id)}
                    aria-label={`Remove ${item.title} from favourites`}
                    className="press grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted hover:bg-input hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )
            })
          )}
        </div>
      ) : null}

      {deck.length === 0 ? (
        <div className="card mx-auto mt-3 grid h-[420px] w-full max-w-md place-items-center p-6 text-center">
          <div>
            <p className="text-4xl">🎉</p>
            <h3 className="mt-3 text-[17px] font-extrabold text-ink">
              You&rsquo;ve seen every plan here
            </h3>
            <p className="mx-auto mt-1.5 max-w-xs text-[12px] leading-relaxed text-muted">
              {saved.length > 0
                ? `${saved.length} ${saved.length === 1 ? 'plan is' : 'plans are'} waiting in your favourites.`
                : 'Nothing saved yet — check the favourites tab, or start something yourself.'}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={resetDeck}
                className="press inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-[11.5px] font-bold text-ink hover:border-disabled"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Show them again
              </button>
              <button
                type="button"
                onClick={() => navigate('/create')}
                className="press inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-[11.5px] font-bold text-white hover:bg-brand-hover"
              >
                Post a plan
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="relative mx-auto mt-3 h-[420px] w-full max-w-md select-none">
            {[2, 1, 0].map((depth) => {
              const plan = deck[depth]
              if (!plan) return null
              const isTop = depth === 0
              const category = categoryById(plan.categoryId)
              const fillPct = Math.min(
                100,
                Math.round((plan.memberCount / plan.maxPeople) * 100),
              )
              const spotsText = plan.isFull
                ? 'Full house'
                : plan.spotsLeft <= 2
                  ? `${plan.spotsLeft} spot${plan.spotsLeft === 1 ? '' : 's'} left`
                  : `${plan.memberCount} going`

              return (
                <article
                  key={plan.id}
                  onPointerDown={isTop ? onPointerDown : undefined}
                  onPointerMove={isTop ? onPointerMove : undefined}
                  onPointerUp={isTop ? onPointerUp : undefined}
                  onPointerCancel={isTop ? onPointerCancel : undefined}
                  onClick={() => {
                    if (!isTop || draggedRef.current) return
                    navigate(`/plan/${plan.id}`)
                  }}
                  style={{
                    zIndex: 10 - depth,
                    transform: isTop
                      ? `translate(${drag.x}px, ${drag.y}px) rotate(${rotate}deg)`
                      : `translateY(${depth * 12}px) scale(${1 - depth * 0.045})`,
                    opacity: isTop ? 1 : depth === 1 ? 0.9 : 0.7,
                    transition: drag.active
                      ? 'none'
                      : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease',
                    cursor: isTop ? (drag.active ? 'grabbing' : 'grab') : 'default',
                    pointerEvents: isTop ? 'auto' : 'none',
                    touchAction: 'none',
                  }}
                  className="card absolute inset-x-0 top-0 flex h-[420px] flex-col overflow-hidden p-5"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full opacity-15 blur-3xl"
                    style={{ background: category.hex }}
                  />

                  {isTop ? (
                    <>
                      <div
                        className="pointer-events-none absolute right-5 top-5 z-20 rotate-12 rounded-xl border-2 border-success bg-card/70 px-3 py-1 text-[15px] font-black uppercase tracking-[0.18em] text-success"
                        style={{ opacity: saveOpacity }}
                      >
                        Save
                      </div>
                      <div
                        className="pointer-events-none absolute left-5 top-5 z-20 -rotate-12 rounded-xl border-2 border-danger bg-card/70 px-3 py-1 text-[15px] font-black uppercase tracking-[0.18em] text-danger"
                        style={{ opacity: passOpacity }}
                      >
                        Pass
                      </div>
                    </>
                  ) : null}

                  <div className="relative flex items-center justify-between gap-3">
                    <span
                      className={clsx(
                        'inline-flex items-center gap-1.5 rounded-full bg-input px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.1em]',
                        category.text,
                      )}
                    >
                      <span className="text-[12px]">{category.emoji}</span>
                      {category.label}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {formatPlanTime(plan.startsAt)}
                    </span>
                  </div>

                  <h3 className="relative mt-4 line-clamp-3 text-[23px] font-extrabold leading-[1.15] tracking-tight text-ink">
                    {plan.title}
                  </h3>
                  {plan.description ? (
                    <p className="relative mt-2 line-clamp-3 text-[12.5px] leading-relaxed text-muted">
                      {plan.description}
                    </p>
                  ) : null}

                  <div className="relative mt-4 grid grid-cols-2 gap-2 text-[11.5px] text-muted">
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {plan.city} · {formatDistance(plan.distanceM)}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      {formatDuration(plan.durationMin)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 shrink-0" />
                      {plan.memberCount}/{plan.maxPeople} going
                    </span>
                    <span
                      className={clsx(
                        'inline-flex items-center gap-1.5 font-semibold',
                        plan.isFull || plan.spotsLeft <= 2
                          ? 'text-danger'
                          : 'text-muted',
                      )}
                    >
                      {spotsText}
                    </span>
                  </div>

                  <div className="relative mt-4 flex items-center gap-2">
                    <Avatar user={plan.host} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-semibold text-ink">
                        {plan.host.displayName}
                      </p>
                      <p className="truncate text-[10.5px] text-muted">
                        Hosting ·{' '}
                        {plan.joinPolicy === 'approval'
                          ? 'approves each request'
                          : 'open to join'}
                      </p>
                    </div>
                    <span className="ml-auto shrink-0">
                      <AvatarStack users={plan.membersPreview} max={3} />
                    </span>
                  </div>

                  <div className="relative mt-auto">
                    <div className="h-1 overflow-hidden rounded-full bg-input">
                      <div
                        className={clsx(
                          'h-full rounded-full transition-[width] duration-500',
                          plan.isFull ? 'bg-danger' : 'bg-brand',
                        )}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-muted">
                        {plan.joined
                          ? "You're in"
                          : plan.requestPending
                            ? 'Request pending'
                            : plan.hosting
                              ? 'You host this'
                              : 'Tap to see the plan'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand">
                        View plan
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>

          <div className="mx-auto mt-4 flex max-w-md items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => fly('left')}
              disabled={!top || leaving !== null}
              aria-label="Pass on this plan"
              className="press grid h-12 w-12 place-items-center rounded-full border border-danger/30 bg-danger/5 text-danger hover:bg-danger/10 disabled:opacity-40"
            >
              <X className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={undo}
              disabled={history.length === 0}
              aria-label="Undo last swipe"
              className="press grid h-10 w-10 place-items-center rounded-full border border-line bg-card text-muted hover:border-disabled hover:text-ink disabled:opacity-40"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => fly('right')}
              disabled={!top || leaving !== null}
              aria-label="Save this plan to favourites"
              className="press grid h-12 w-12 place-items-center rounded-full border border-success/30 bg-success/5 text-success hover:bg-success/10 disabled:opacity-40"
            >
              <Heart className="h-5 w-5" />
            </button>
          </div>

          <p className="mt-3 text-center text-[10.5px] text-muted">
            {deck.length} {deck.length === 1 ? 'plan' : 'plans'} left in the
            deck
          </p>
        </>
      )}
    </div>
  )
}

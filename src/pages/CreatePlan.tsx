import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarClock,
  Check,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
} from 'lucide-react'
import clsx from 'clsx'
import { Button, Field, IconButton, Label, inputClass } from '../components/ui'
import { CATEGORIES } from '../lib/categories'
import {
  formatDistance,
  formatDuration,
  nextQuarterHour,
  toLocalInputValue,
} from '../lib/format'
import { useApp } from '../lib/store'
import type { CategoryId } from '../lib/types'

const DURATIONS = [30, 60, 90, 120, 180, 240]

export function CreatePlan() {
  const { me, center, createPlan } = useApp()
  const navigate = useNavigate()

  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<CategoryId>('hiking')
  const [description, setDescription] = useState('')
  const [placeLabel, setPlaceLabel] = useState('')
  const [startsAt, setStartsAt] = useState(() => toLocalInputValue(nextQuarterHour(180)))
  const [durationMin, setDurationMin] = useState(120)
  const [maxPeople, setMaxPeople] = useState(6)
  const [coords, setCoords] = useState(center)
  const [source, setSource] = useState<'saved' | 'gps'>('saved')
  const [locating, setLocating] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const selectedCategory = CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0]
  const startsAtDate = new Date(startsAt)
  const startValid = !Number.isNaN(startsAtDate.getTime()) && startsAtDate.getTime() > Date.now()
  const valid = title.trim().length >= 3 && startValid

  function locate() {
    if (!('geolocation' in navigator)) return
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({ lat: position.coords.latitude, lng: position.coords.longitude })
        setSource('gps')
        setLocating(false)
      },
      () => setLocating(false),
      { timeout: 8000, maximumAge: 30_000 },
    )
  }

  async function handleSubmit() {
    if (!valid || submitting) return
    setSubmitting(true)
    const plan = await createPlan({
      title,
      description,
      categoryId: category,
      placeLabel,
      lat: coords.lat,
      lng: coords.lng,
      startsAt: startsAtDate.toISOString(),
      durationMin,
      maxPeople,
    })
    setSubmitting(false)
    if (plan) navigate(`/plan/${plan.id}`)
  }

  if (!me) return null

  return (
    <div className="mx-auto max-w-2xl">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">
            New plan
          </p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-tight tracking-tight text-ink">
            What are we doing?
          </h1>
          <p className="mt-1.5 text-[12.5px] text-muted">
            Visible to people inside your {formatDistance(me.radiusM)} radius.
          </p>
        </div>
        <IconButton label="Back" onClick={() => navigate(-1)} className="mt-1">
          <ArrowLeft className="h-4 w-4" />
        </IconButton>
      </header>

      <div className="mt-6 space-y-5">
        <div className="card p-4">
          <Label htmlFor="plan-title" hint={`${title.length}/70`}>
            Title
          </Label>
          <div className="flex items-center gap-3">
            <div
              className={clsx(
                'grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-xl ring-1 ring-line',
                selectedCategory.tile,
              )}
            >
              {selectedCategory.emoji}
            </div>
            <input
              id="plan-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={70}
              placeholder="Sunrise walk along the Vistula"
              className="w-full bg-transparent py-1 text-[18px] font-bold text-ink outline-none placeholder:font-semibold placeholder:text-disabled"
              autoFocus
            />
          </div>
        </div>

        <Field label="Category">
          <div className="grid grid-cols-3 gap-2">
            {CATEGORIES.map((option) => {
              const active = option.id === category
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setCategory(option.id)}
                  className={clsx(
                    'press flex items-center gap-2 rounded-xl border p-3 text-left',
                    active
                      ? 'border-brand bg-brand/10'
                      : 'border-line bg-input hover:border-disabled',
                  )}
                >
                  <span
                    className={clsx(
                      'grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-sm ring-1 ring-line',
                      option.tile,
                    )}
                  >
                    {option.emoji}
                  </span>
                  <span
                    className={clsx(
                      'truncate text-[11.5px] font-semibold',
                      active ? 'text-ink' : 'text-muted',
                    )}
                  >
                    {option.label}
                  </span>
                </button>
              )
            })}
          </div>
        </Field>

        <Field label="Details" hint="optional">
          <textarea
            rows={3}
            maxLength={240}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Pace, gear, meeting point, whether beginners are welcome…"
            className={clsx(inputClass, 'resize-none leading-relaxed')}
          />
        </Field>

        <div className="card space-y-4 p-4">
          <Field label="Meeting spot" hint="a name people can find">
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand" />
              <input
                value={placeLabel}
                onChange={(event) => setPlaceLabel(event.target.value)}
                maxLength={60}
                placeholder="Bulwary Wiślane"
                className={clsx(inputClass, 'pl-10')}
              />
            </div>
          </Field>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-input p-3">
            <div className="min-w-0">
              <p className="text-[12px] font-semibold text-ink">
                {source === 'gps' ? 'Pinned at your GPS position' : 'Pinned at your saved location'}
              </p>
              <p className="mt-0.5 text-[10.5px] text-muted">
                {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={locate}
              disabled={locating || source === 'gps'}
              className="shrink-0"
            >
              {locating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : source === 'gps' ? (
                <Check className="h-3.5 w-3.5 text-success" />
              ) : (
                <LocateFixed className="h-3.5 w-3.5" />
              )}
              GPS
            </Button>
          </div>
        </div>

        <div className="card space-y-4 p-4">
          <Field label="Starts" hint="local time">
            <div className="relative">
              <CalendarClock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand" />
              <input
                type="datetime-local"
                value={startsAt}
                min={toLocalInputValue(new Date())}
                onChange={(event) => setStartsAt(event.target.value)}
                className={clsx(inputClass, 'pl-10')}
              />
            </div>
            {!startValid ? (
              <p className="mt-1.5 text-[11px] text-danger">Pick a time in the future.</p>
            ) : null}
          </Field>

          <div>
            <Label>How long?</Label>
            <div className="flex flex-wrap gap-2">
              {DURATIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setDurationMin(option)}
                  className={clsx(
                    'press rounded-xl border px-3 py-2 text-[11.5px] font-semibold',
                    durationMin === option
                      ? 'border-brand bg-brand/10 text-brand'
                      : 'border-line bg-input text-muted hover:border-disabled',
                  )}
                >
                  {formatDuration(option)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <div>
              <Label>Group size</Label>
              <p className="-mt-1 text-[11px] text-muted">including you</p>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-line bg-input px-2 py-1.5">
              <button
                type="button"
                aria-label="Fewer people"
                onClick={() => setMaxPeople((n) => Math.max(2, n - 1))}
                className="press grid h-8 w-8 place-items-center rounded-lg bg-card text-ink hover:bg-line"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-6 text-center text-[15px] font-extrabold text-ink">
                {maxPeople}
              </span>
              <button
                type="button"
                aria-label="More people"
                onClick={() => setMaxPeople((n) => Math.min(20, n + 1))}
                className="press grid h-8 w-8 place-items-center rounded-lg bg-card text-ink hover:bg-line"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6">
        <Button full size="lg" onClick={handleSubmit} disabled={!valid || submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Post plan'}
        </Button>
        <p className="mt-2 text-center text-[11px] text-disabled">
          {valid ? 'You can cancel any time from the plan page.' : 'Add a title and a future start time.'}
        </p>
      </div>
    </div>
  )
}

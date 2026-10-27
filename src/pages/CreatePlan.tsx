import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarClock,
  Globe2,
  Loader2,
  LocateFixed,
  Lock,
  MapPin,
  Minus,
  Plus,
  UserCheck,
} from 'lucide-react'
import clsx from 'clsx'
import { LocationPickerMap } from '../components/LocationMap'
import { Button, Field, IconButton, Label, inputClass } from '../components/ui'
import { CATEGORIES } from '../lib/categories'
import {
  formatDistance,
  formatDuration,
  nextQuarterHour,
  toLocalInputValue,
} from '../lib/format'
import { reverseGeocode, type EstimatedLocation } from '../lib/geocode'
import { useApp } from '../lib/store'
import type { CategoryId, JoinPolicy, Point } from '../lib/types'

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
  const [joinPolicy, setJoinPolicy] = useState<JoinPolicy>('open')
  const [pin, setPin] = useState<Point | null>(null)
  const [location, setLocation] = useState<EstimatedLocation | null>(null)
  const [geocoding, setGeocoding] = useState(false)
  const [locationError, setLocationError] = useState<string | null>(null)
  const [focusKey, setFocusKey] = useState(0)
  const [locating, setLocating] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const selectedCategory = CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0]
  const startsAtDate = new Date(startsAt)
  const startValid = !Number.isNaN(startsAtDate.getTime()) && startsAtDate.getTime() > Date.now()
  const valid =
    title.trim().length >= 3 && startValid && Boolean(location) && !geocoding

  useEffect(() => {
    if (!pin) {
      setLocation(null)
      setLocationError(null)
      setGeocoding(false)
      return
    }

    let alive = true
    const controller = new AbortController()
    setLocation(null)
    setLocationError(null)
    setGeocoding(true)

    const timer = window.setTimeout(() => {
      reverseGeocode(pin, controller.signal)
        .then((next) => {
          if (!alive) return
          setLocation(next)
          setGeocoding(false)
        })
        .catch((error: unknown) => {
          if (!alive) return
          if (error instanceof DOMException && error.name === 'AbortError') return
          setLocationError(
            error instanceof Error
              ? error.message
              : 'Could not estimate this address. Please try another point.',
          )
          setGeocoding(false)
        })
    }, 450)

    return () => {
      alive = false
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [pin])

  function pickLocation(next: Point) {
    setPin(next)
    setLocationError(null)
  }

  function locate() {
    if (!('geolocation' in navigator)) {
      setLocationError('Geolocation is not available in this browser. Pick a point on the map.')
      return
    }
    setLocating(true)
    setLocationError(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setPin({ lat: position.coords.latitude, lng: position.coords.longitude })
        setFocusKey((value) => value + 1)
        setLocating(false)
      },
      () => {
        setLocating(false)
        setLocationError(
          'Could not read your GPS position. Pick a point on the map instead.',
        )
      },
      { timeout: 8000, maximumAge: 30_000 },
    )
  }

  async function handleSubmit() {
    if (!valid || !location || submitting) return
    setSubmitting(true)
    const plan = await createPlan({
      title,
      description,
      categoryId: category,
      placeLabel: placeLabel.trim() || location.areaLabel || location.city,
      city: location.city,
      country: location.country,
      areaLabel: location.areaLabel,
      address: location.address,
      joinPolicy,
      lat: location.lat,
      lng: location.lng,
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
          <div className="flex items-start justify-between gap-3">
            <div>
              <Label>Meeting area</Label>
              <p className="-mt-1 text-[11px] leading-relaxed text-muted">
                Pick the exact spot on the map. Everyone else only sees the city and country
                until you accept them.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={locate}
              disabled={locating}
              className="shrink-0"
            >
              {locating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LocateFixed className="h-3.5 w-3.5" />
              )}
              GPS
            </Button>
          </div>

          <LocationPickerMap
            center={center}
            value={pin}
            onPick={pickLocation}
            focusKey={focusKey}
          />

          <div className="rounded-2xl border border-line bg-input p-3.5">
            {!pin ? (
              <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                Tap the map or use GPS to choose the meeting area. A map selection is
                required before the plan can be posted.
              </p>
            ) : geocoding ? (
              <p className="flex items-center gap-2 text-[11.5px] font-medium text-muted">
                <Loader2 className="h-4 w-4 animate-spin text-brand" />
                Estimating the address…
              </p>
            ) : locationError ? (
              <p className="text-[11.5px] font-medium leading-relaxed text-danger">
                {locationError}
              </p>
            ) : location ? (
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                    Estimated address
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[12px] font-semibold leading-snug text-ink">
                    {location.address}
                  </p>
                  <p className="mt-1 text-[10.5px] text-muted">
                    Public area: {location.city}, {location.country}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          <Field label="Meeting spot name" hint="host-only">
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
        </div>

        <div className="card space-y-3 p-4">
          <div>
            <Label>Who can join?</Label>
            <p className="-mt-1 text-[11px] leading-relaxed text-muted">
              You can review every request before sharing the approximate area.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setJoinPolicy('open')}
              className={clsx(
                'press flex items-start gap-3 rounded-xl border p-3 text-left',
                joinPolicy === 'open'
                  ? 'border-brand bg-brand/10'
                  : 'border-line bg-input hover:border-disabled',
              )}
            >
              <Globe2
                className={clsx(
                  'mt-0.5 h-4 w-4 shrink-0',
                  joinPolicy === 'open' ? 'text-brand' : 'text-muted',
                )}
              />
              <span>
                <span className="block text-[12px] font-bold text-ink">
                  Open to everyone
                </span>
                <span className="mt-0.5 block text-[10.5px] leading-relaxed text-muted">
                  People join instantly and see the approximate area.
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setJoinPolicy('approval')}
              className={clsx(
                'press flex items-start gap-3 rounded-xl border p-3 text-left',
                joinPolicy === 'approval'
                  ? 'border-brand bg-brand/10'
                  : 'border-line bg-input hover:border-disabled',
              )}
            >
              <UserCheck
                className={clsx(
                  'mt-0.5 h-4 w-4 shrink-0',
                  joinPolicy === 'approval' ? 'text-brand' : 'text-muted',
                )}
              />
              <span>
                <span className="block text-[12px] font-bold text-ink">Ask to join</span>
                <span className="mt-0.5 block text-[10.5px] leading-relaxed text-muted">
                  You accept people from the plan page before they see the area.
                </span>
              </span>
            </button>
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
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <Lock className="h-4 w-4" />
              Post plan
            </>
          )}
        </Button>
        <p className="mt-2 text-center text-[11px] text-disabled">
          {!location
            ? 'Choose a meeting area on the map to continue.'
            : valid
              ? 'The exact pin stays private. Guests see the approximate area only after you accept them.'
              : 'Add a title and a future start time.'}
        </p>
      </div>
    </div>
  )
}

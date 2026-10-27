import { useState } from 'react'
import { AlertCircle, AtSign, Check, Loader2, LocateFixed, Mail, MapPin } from 'lucide-react'
import clsx from 'clsx'
import { Avatar } from '../components/Avatar'
import { BrandLogo } from '../components/Logo'
import { Button, Field, inputClass } from '../components/ui'
import { AVATAR_COLORS, AVATAR_EMOJI, CATEGORIES, RADIUS_OPTIONS } from '../lib/categories'
import { formatDistance } from '../lib/format'
import { DEMO_CENTER } from '../lib/geo'
import { reverseGeocode } from '../lib/geocode'
import { useApp } from '../lib/store'
import type { CategoryId, Point } from '../lib/types'

type Mode = 'signin' | 'register'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const HANDLE_RE = /^[a-z0-9._]{3,24}$/i

/** Formal guidance for values that cannot be an email address or handle. */
function identifierProblem(value: string): string | null {
  const trimmed = value.trim()
  if (trimmed.startsWith('@')) {
    return HANDLE_RE.test(trimmed.slice(1))
      ? null
      : 'Please enter a valid handle, for example @zofia.warsaw.'
  }
  if (trimmed.includes('@')) {
    return EMAIL_RE.test(trimmed)
      ? null
      : 'Please enter a valid email address, for example name@example.com.'
  }
  return HANDLE_RE.test(trimmed)
    ? null
    : 'Please enter a valid email address or handle.'
}

/** Inline, formal error shared by both auth forms. */
function FormError({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-2xl border border-danger/25 bg-danger/5 px-3.5 py-3 text-[12px] font-medium leading-relaxed text-danger"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  )
}

export function Auth() {
  const { login, register, notify } = useApp()
  const [mode, setMode] = useState<Mode>('signin')
  const [submitting, setSubmitting] = useState(false)

  // Sign in
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [signInError, setSignInError] = useState<string | null>(null)

  // Create account
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [handle, setHandle] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [emoji, setEmoji] = useState(AVATAR_EMOJI[2])
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0])
  const [radius, setRadius] = useState(5000)
  const [coords, setCoords] = useState<Point>(DEMO_CENTER)
  const [locationLabel, setLocationLabel] = useState('Warsaw, Poland')
  const [estimatedAddress, setEstimatedAddress] = useState('')
  const [interests, setInterests] = useState<CategoryId[]>([])
  const [locating, setLocating] = useState(false)
  const [registerError, setRegisterError] = useState<string | null>(null)

  const emailProblem =
    email.trim().length > 0 && !EMAIL_RE.test(email.trim())
      ? 'Please enter a valid email address, for example name@example.com.'
      : null
  const passwordProblem =
    newPassword.length > 0 && newPassword.length < 8
      ? 'Your password must contain at least 8 characters.'
      : null

  const signInValid = identifier.trim().length > 0 && password.length > 0
  const registerValid =
    displayName.trim().length >= 2 &&
    EMAIL_RE.test(email.trim()) &&
    newPassword.length >= 8

  function toggleInterest(id: CategoryId) {
    setInterests((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  function locate() {
    if (!('geolocation' in navigator)) {
      notify('Geolocation is not available in this browser', 'error')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const point = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        }
        try {
          const estimate = await reverseGeocode(point)
          setCoords(point)
          setEstimatedAddress(estimate.address)
          setLocationLabel(`${estimate.city}, ${estimate.country}`)
          notify(`Estimated location: ${estimate.address}`)
        } catch (error) {
          notify(
            error instanceof Error ? error.message : 'Could not estimate your address',
            'error',
          )
        } finally {
          setLocating(false)
        }
      },
      () => {
        setLocating(false)
        notify('Could not read your location. Warsaw is still selected.', 'error')
      },
      { timeout: 8000, maximumAge: 30_000 },
    )
  }

  async function handleSignIn() {
    if (submitting) return
    const problem =
      identifierProblem(identifier) ??
      (password.length === 0 ? 'Please enter your password.' : null)
    if (problem) {
      setSignInError(problem)
      return
    }

    setSignInError(null)
    setSubmitting(true)
    const result = await login(identifier.trim(), password)
    setSubmitting(false)
    if (!result.ok) {
      setSignInError(result.error ?? 'We could not sign you in. Please try again.')
    }
  }

  async function handleRegister() {
    if (!registerValid || submitting) return
    setRegisterError(null)
    setSubmitting(true)
    const result = await register({
      email: email.trim().toLowerCase(),
      password: newPassword,
      handle: handle.trim().toLowerCase() || undefined,
      displayName: displayName.trim(),
      avatarEmoji: emoji,
      avatarColor,
      radiusM: radius,
      lat: coords.lat,
      lng: coords.lng,
      locationLabel: locationLabel.trim() || 'Warsaw, Poland',
      interests,
    })
    setSubmitting(false)
    if (!result.ok) {
      setRegisterError(result.error ?? 'We could not create your account. Please try again.')
    }
  }

  function switchMode(next: Mode) {
    setMode(next)
    setSignInError(null)
    setRegisterError(null)
  }

  return (
    <div className="app-bg min-h-dvh px-4 py-8 sm:px-6">
      <div className="mx-auto grid w-full max-w-5xl items-center gap-8 lg:grid-cols-[1fr_460px] lg:gap-12">
        <section className="hidden lg:block">
          <div className="flex items-center gap-3">
            <BrandLogo className="h-12 w-12" />
            <span className="text-[34px] font-extrabold tracking-tight text-ink">Friender</span>
          </div>
          <h1 className="mt-8 text-[40px] font-extrabold leading-[1.08] tracking-tight text-ink">
            Plans with people
            <br />
            who are already nearby.
          </h1>
          <p className="mt-4 max-w-md text-[14px] leading-relaxed text-muted">
            Post a walk, a run, a coffee, or a game night. People in your neighbourhood see it,
            join in one tap, and meet you there. Plans, no matches.
          </p>

          <ul className="mt-8 space-y-3">
            {[
              'A real account keeps your plans and messages together.',
              'Your discovery radius decides how far plans can travel.',
              'Warsaw is the starting point — switch to your GPS position any time.',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[12.5px] text-muted">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-success/10 text-success">
                  <Check className="h-3 w-3" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="w-full">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <BrandLogo className="h-9 w-9" />
            <span className="text-[26px] font-extrabold tracking-tight text-ink">Friender</span>
          </div>

          <div className="card overflow-hidden">
            <div className="flex border-b border-line bg-input p-1.5">
              {(
                [
                  { id: 'signin' as const, label: 'Sign in' },
                  { id: 'register' as const, label: 'Create account' },
                ]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchMode(tab.id)}
                  className={clsx(
                    'press flex-1 rounded-xl px-3 py-2.5 text-[12.5px] font-bold transition-colors',
                    mode === tab.id
                      ? 'bg-card text-ink shadow-sm'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {mode === 'signin' ? (
              <div className="space-y-4 p-5 sm:p-6">
                <div>
                  <h2 className="text-[20px] font-extrabold tracking-tight text-ink">
                    Welcome back
                  </h2>
                  <p className="mt-1 text-[12px] text-muted">
                    Use your email address or your @handle.
                  </p>
                </div>

                <Field label="Email or handle" htmlFor="signin-identifier">
                  <div className="relative">
                    <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      id="signin-identifier"
                      value={identifier}
                      onChange={(event) => {
                        setIdentifier(event.target.value)
                        setSignInError(null)
                      }}
                      autoComplete="username"
                      placeholder="you@example.com"
                      className={clsx(inputClass, 'pl-10')}
                    />
                  </div>
                </Field>

                <Field label="Password" htmlFor="signin-password">
                  <input
                    id="signin-password"
                    type="password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value)
                      setSignInError(null)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void handleSignIn()
                    }}
                    autoComplete="current-password"
                    placeholder="Your password"
                    className={inputClass}
                  />
                </Field>

                {signInError ? <FormError message={signInError} /> : null}

                <Button full size="lg" onClick={handleSignIn} disabled={!signInValid || submitting}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign in'}
                </Button>

                <p className="text-center text-[11.5px] text-muted">
                  New to Friender?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-bold text-brand hover:text-brand-hover"
                  >
                    Create an account
                  </button>
                </p>
              </div>
            ) : (
              <div className="space-y-5 p-5 sm:p-6">
                <div>
                  <h2 className="text-[20px] font-extrabold tracking-tight text-ink">
                    Create your account
                  </h2>
                  <p className="mt-1 text-[12px] text-muted">
                    This is a real Friender account — not a browser profile.
                  </p>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-line bg-input p-3">
                  <Avatar
                    user={{ displayName: displayName || 'You', avatarEmoji: emoji, avatarColor }}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-ink">
                      {displayName.trim() || 'Your name'}
                    </p>
                    <p className="truncate text-[11px] text-muted">
                      {handle.trim() ? `@${handle.trim().toLowerCase()}` : 'Handle generated for you'}
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Display name" htmlFor="register-name">
                    <input
                      id="register-name"
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      maxLength={28}
                      autoComplete="name"
                      placeholder="Zofia"
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Handle" hint="optional" htmlFor="register-handle">
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">
                        @
                      </span>
                      <input
                        id="register-handle"
                        value={handle}
                        onChange={(event) =>
                          setHandle(event.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))
                        }
                        maxLength={24}
                        autoComplete="username"
                        placeholder="zofia.warsaw"
                        className={clsx(inputClass, 'pl-9')}
                      />
                    </div>
                  </Field>
                </div>

                <Field label="Email" htmlFor="register-email">
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      id="register-email"
                      type="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value)
                        setRegisterError(null)
                      }}
                      autoComplete="email"
                      placeholder="you@example.com"
                      aria-invalid={Boolean(emailProblem)}
                      aria-describedby={emailProblem ? 'register-email-error' : undefined}
                      className={clsx(
                        inputClass,
                        'pl-10',
                        emailProblem &&
                          'border-danger focus:border-danger focus:ring-danger/10',
                      )}
                    />
                  </div>
                  {emailProblem ? (
                    <p
                      id="register-email-error"
                      className="mt-1.5 text-[11.5px] font-medium text-danger"
                    >
                      {emailProblem}
                    </p>
                  ) : null}
                </Field>

                <Field label="Password" hint="at least 8 characters" htmlFor="register-password">
                  <input
                    id="register-password"
                    type="password"
                    value={newPassword}
                    onChange={(event) => {
                      setNewPassword(event.target.value)
                      setRegisterError(null)
                    }}
                    autoComplete="new-password"
                    placeholder="Choose a password"
                    aria-invalid={Boolean(passwordProblem)}
                    aria-describedby={passwordProblem ? 'register-password-error' : undefined}
                    className={clsx(
                      inputClass,
                      passwordProblem &&
                        'border-danger focus:border-danger focus:ring-danger/10',
                    )}
                  />
                  {passwordProblem ? (
                    <p
                      id="register-password-error"
                      className="mt-1.5 text-[11.5px] font-medium text-danger"
                    >
                      {passwordProblem}
                    </p>
                  ) : null}
                </Field>

                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                    Avatar
                  </p>
                  <div className="grid grid-cols-9 gap-1.5">
                    {AVATAR_EMOJI.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setEmoji(option)}
                        aria-label={`Choose ${option}`}
                        className={clsx(
                          'press grid aspect-square place-items-center rounded-lg text-base transition',
                          emoji === option
                            ? 'bg-brand/10 ring-2 ring-brand'
                            : 'bg-input hover:bg-line',
                        )}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {AVATAR_COLORS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setAvatarColor(option)}
                        aria-label="Choose avatar colour"
                        className={clsx(
                          'press h-7 w-7 rounded-full bg-gradient-to-br',
                          option,
                          avatarColor === option
                            ? 'ring-2 ring-ink ring-offset-2 ring-offset-card'
                            : 'ring-1 ring-line',
                        )}
                      />
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-line bg-input p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[12px] font-bold text-ink">Discovery area</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-muted">
                        <MapPin className="h-3 w-3 text-brand" />
                        {locationLabel} · {formatDistance(radius)}
                      </p>
                      {estimatedAddress ? (
                        <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-disabled">
                          Estimated: {estimatedAddress}
                        </p>
                      ) : null}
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

                  <select
                    value={radius}
                    onChange={(event) => setRadius(Number(event.target.value))}
                    aria-label="Discovery radius"
                    className="mt-3 w-full rounded-xl border border-line bg-card px-3 py-2.5 text-[12px] font-semibold text-ink outline-none focus:border-brand"
                  >
                    {RADIUS_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        Within {formatDistance(option)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                    Interests <span className="font-normal normal-case text-disabled">optional</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((category) => {
                      const active = interests.includes(category.id)
                      return (
                        <button
                          key={category.id}
                          type="button"
                          onClick={() => toggleInterest(category.id)}
                          className={clsx(
                            'press inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold',
                            active
                              ? 'border-brand bg-brand/10 text-brand'
                              : 'border-line bg-input text-muted hover:border-disabled',
                          )}
                        >
                          <span>{category.emoji}</span>
                          {category.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {registerError ? <FormError message={registerError} /> : null}

                <Button
                  full
                  size="lg"
                  onClick={handleRegister}
                  disabled={!registerValid || submitting}
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create account'}
                </Button>

                <p className="text-center text-[10.5px] leading-relaxed text-disabled">
                  By creating an account you agree to meet safely in public places and treat
                  everyone with respect.
                </p>
              </div>
            )}
          </div>

          {mode === 'register' ? (
            <p className="mt-4 text-center text-[11px] text-muted">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="font-bold text-brand hover:text-brand-hover"
              >
                Sign in
              </button>
            </p>
          ) : null}
        </section>
      </div>
    </div>
  )
}

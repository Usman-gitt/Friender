import { useState } from 'react'
import {
  Loader2,
  LocateFixed,
  LogOut,
  Mail,
  MapPin,
  Trophy,
  UserRound,
  Users,
} from 'lucide-react'
import clsx from 'clsx'
import { Avatar } from '../components/Avatar'
import { Achievements } from '../components/Achievements'
import { PeopleMet } from '../components/PeopleMet'
import { PageHeader } from '../components/EmptyState'
import { Button, Field, Label, Pill, inputClass } from '../components/ui'
import { AVATAR_COLORS, AVATAR_EMOJI, CATEGORIES, RADIUS_OPTIONS } from '../lib/categories'
import { formatDistance } from '../lib/format'
import { reverseGeocode } from '../lib/geocode'
import { useApp } from '../lib/store'
import type { CategoryId } from '../lib/types'

const SECTIONS = [
  { id: 'profile-details', label: 'Your details', icon: UserRound },
  { id: 'profile-achievements', label: 'Achievements', icon: Trophy },
  { id: 'profile-people', label: 'People you’ve met', icon: Users },
] as const

export function Profile() {
  const { me, updateProfile, logout, notify } = useApp()

  const [name, setName] = useState(me?.displayName ?? '')
  const [bio, setBio] = useState(me?.bio ?? '')
  const [locationLabel, setLocationLabel] = useState(me?.locationLabel ?? 'Warsaw, Poland')
  const [estimatedAddress, setEstimatedAddress] = useState('')
  const [radius, setRadius] = useState(me?.radiusM ?? 5000)
  const [locating, setLocating] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [activeSection, setActiveSection] = useState<string>('profile-details')

  if (!me) return null

  function jumpTo(sectionId: string) {
    setActiveSection(sectionId)
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function saveName() {
    const trimmed = name.trim()
    if (trimmed.length >= 2 && trimmed !== me?.displayName) {
      void updateProfile({ displayName: trimmed })
    } else if (trimmed.length < 2) {
      setName(me?.displayName ?? '')
    }
  }

  function saveBio() {
    const trimmed = bio.trim()
    if (trimmed !== me?.bio) void updateProfile({ bio: trimmed })
  }

  function saveLocationLabel() {
    const trimmed = locationLabel.trim() || 'Warsaw, Poland'
    setLocationLabel(trimmed)
    if (trimmed !== me?.locationLabel) void updateProfile({ locationLabel: trimmed })
  }

  async function toggleInterest(id: CategoryId) {
    const next = me?.interests.includes(id)
      ? me.interests.filter((item) => item !== id)
      : [...(me?.interests ?? []), id]
    await updateProfile({ interests: next })
  }

  async function setAvatar(patch: { avatarEmoji?: string; avatarColor?: string }) {
    await updateProfile(patch)
  }

  function locate() {
    if (!('geolocation' in navigator)) {
      notify('Geolocation is not available here', 'error')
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
          const label = `${estimate.city}, ${estimate.country}`
          const ok = await updateProfile({
            lat: point.lat,
            lng: point.lng,
            locationLabel: label,
          })
          if (ok) {
            setLocationLabel(label)
            setEstimatedAddress(estimate.address)
            notify(`Estimated location: ${estimate.address}`)
          }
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
        notify('Could not get your location', 'error')
      },
      { timeout: 8000, maximumAge: 30_000 },
    )
  }

  async function handleSignOut() {
    await logout()
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Profile"
        subtitle="Your account and how far your plans travel."
        action={<Pill tone="live">@{me.handle}</Pill>}
      />

      <div className="mt-5 lg:grid lg:grid-cols-[190px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <nav aria-label="Profile sections" className="mb-4 lg:sticky lg:top-24 lg:mb-0">
          <div className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
            {SECTIONS.map((section) => {
              const Icon = section.icon
              const active = activeSection === section.id
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => jumpTo(section.id)}
                  aria-current={active ? 'true' : undefined}
                  className={clsx(
                    'press inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-[11.5px] font-semibold lg:w-full',
                    active
                      ? 'bg-brand text-white'
                      : 'border border-line bg-card text-muted hover:border-disabled hover:text-ink',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="whitespace-nowrap">{section.label}</span>
                </button>
              )
            })}
          </div>
        </nav>

        <div className="min-w-0">
          <div id="profile-details" className="scroll-mt-24">
            <section className="card flex items-center gap-4 p-5">
              <Avatar
                user={{ ...me, displayName: name || me.displayName }}
                size="lg"
                className="h-20 w-20 text-3xl"
              />
              <div className="min-w-0 flex-1">
                <input
                  value={name}
                  maxLength={28}
                  onChange={(event) => setName(event.target.value)}
                  onBlur={saveName}
                  aria-label="Display name"
                  className="w-full rounded-lg bg-transparent text-[22px] font-extrabold tracking-tight text-ink outline-none focus:bg-input focus:px-1.5"
                />
                <p className="mt-0.5 text-[12px] text-muted">@{me.handle}</p>
                <p className="mt-1 flex items-center gap-1 text-[10.5px] text-muted">
                  <Mail className="h-3 w-3 text-brand" />
                  {me.email}
                </p>
              </div>
            </section>

            <section className="card mt-4 p-5">
              <Field label="About you" hint={`${bio.length}/120`} htmlFor="profile-bio">
                <textarea
                  id="profile-bio"
                  rows={3}
                  maxLength={120}
                  value={bio}
                  onChange={(event) => setBio(event.target.value)}
                  onBlur={saveBio}
                  placeholder="What do you like doing around the city?"
                  className={clsx(inputClass, 'resize-none leading-relaxed')}
                />
              </Field>
            </section>

            <section className="card mt-4 space-y-4 p-5">
              <Label>Avatar</Label>
              <div className="grid grid-cols-9 gap-1.5">
                {AVATAR_EMOJI.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => void setAvatar({ avatarEmoji: option })}
                    aria-label={`Choose ${option}`}
                    className={clsx(
                      'press grid aspect-square place-items-center rounded-lg text-base transition',
                      me.avatarEmoji === option
                        ? 'bg-brand/10 ring-2 ring-brand'
                        : 'bg-input hover:bg-line',
                    )}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AVATAR_COLORS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => void setAvatar({ avatarColor: option })}
                    aria-label="Choose avatar colour"
                    className={clsx(
                      'press h-7 w-7 rounded-full bg-gradient-to-br',
                      option,
                      me.avatarColor === option
                        ? 'ring-2 ring-ink ring-offset-2 ring-offset-card'
                        : 'ring-1 ring-line',
                    )}
                  />
                ))}
              </div>
            </section>

            <section className="card mt-4 space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Label>Discovery radius</Label>
                  <p className="text-[17px] font-extrabold text-ink">{formatDistance(radius)}</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Plans further than this never reach your feed.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={locate}
                  disabled={locating}
                  className="press grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-input text-ink hover:border-disabled hover:bg-card"
                  aria-label="Refresh location"
                >
                  {locating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LocateFixed className="h-4 w-4" />
                  )}
                </button>
              </div>

              <select
                value={radius}
                onChange={(event) => {
                  const next = Number(event.target.value)
                  setRadius(next)
                  void updateProfile({ radiusM: next })
                }}
                aria-label="Discovery radius"
                className="w-full rounded-xl border border-line bg-input px-3 py-2.5 text-[12px] font-semibold text-ink outline-none focus:border-brand"
              >
                {RADIUS_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    Within {formatDistance(option)}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2 rounded-xl border border-line bg-input px-3 py-2.5">
                <MapPin className="h-4 w-4 shrink-0 text-brand" />
                <input
                  value={locationLabel}
                  maxLength={60}
                  onChange={(event) => setLocationLabel(event.target.value)}
                  onBlur={saveLocationLabel}
                  aria-label="Location label"
                  className="w-full bg-transparent text-[12px] font-semibold text-ink outline-none"
                />
              </div>

              <p className="text-[10.5px] leading-relaxed text-muted">
                {estimatedAddress
                  ? `Estimated address: ${estimatedAddress}`
                  : 'The GPS button fills in an estimated address. Raw coordinates are never shown.'}
              </p>
            </section>

            <section className="card mt-4 p-5">
              <Label>Interests</Label>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((category) => {
                  const active = me.interests.includes(category.id)
                  return (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => void toggleInterest(category.id)}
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
            </section>
          </div>

          <div id="profile-achievements" className="scroll-mt-24">
            <Achievements />
          </div>

          <div id="profile-people" className="scroll-mt-24">
            <PeopleMet />
          </div>

          <section className="card mt-4 p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[12.5px] font-bold text-ink">Sign out</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  Your plans stay on Friender. Sign in again any time with {me.email}.
                </p>
              </div>
              <LogOut className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
            </div>

            {confirmSignOut ? (
              <div className="mt-3 flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  full
                  onClick={() => setConfirmSignOut(false)}
                >
                  Stay signed in
                </Button>
                <Button variant="danger" size="sm" full onClick={() => void handleSignOut()}>
                  Sign out
                </Button>
              </div>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                full
                className="mt-3"
                onClick={() => setConfirmSignOut(true)}
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </Button>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

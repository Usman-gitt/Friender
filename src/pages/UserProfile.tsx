import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarDays,
  Eye,
  Heart,
  Loader2,
  MapPin,
} from 'lucide-react'
import clsx from 'clsx'
import { Avatar } from '../components/Avatar'
import { EmptyState } from '../components/EmptyState'
import { Button, IconButton, Pill } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { CATEGORIES } from '../lib/categories'
import { useApp } from '../lib/store'
import type { PublicUser } from '../lib/types'

function joinedLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'a while ago'
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export function UserProfile() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { me, notify } = useApp()

  const [profile, setProfile] = useState<PublicUser | null>(null)
  const [failedId, setFailedId] = useState<string | null>(null)
  const [missingId, setMissingId] = useState<string | null>(null)
  const [liking, setLiking] = useState(false)

  useEffect(() => {
    if (!id) return
    let alive = true

    api
      .publicUser(id)
      .then((next) => {
        if (!alive) return
        setProfile(next)
        setFailedId(null)
        setMissingId(null)
      })
      .catch((error: unknown) => {
        if (!alive) return
        const missing = error instanceof ApiError && error.status === 404
        setFailedId(id)
        setMissingId(missing ? id : null)
        if (!missing) {
          notify(
            error instanceof Error ? error.message : 'Could not load this profile',
            'error',
          )
        }
      })

    return () => {
      alive = false
    }
  }, [id, notify])

  const loading = profile?.id !== id && failedId !== id
  const missing = missingId === id

  if (me?.id === id) return <Navigate to="/profile" replace />

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl animate-pulse">
        <div className="h-10 w-10 rounded-full bg-input" />
        <div className="card mt-4 flex items-center gap-4 p-5">
          <div className="h-20 w-20 rounded-full bg-input" />
          <div className="flex-1 space-y-2">
            <div className="h-5 w-2/5 rounded-full bg-input" />
            <div className="h-3 w-1/4 rounded-full bg-input" />
          </div>
        </div>
        <div className="card mt-4 h-32" />
      </div>
    )
  }

  if (missing || !profile || profile.id !== id) {
    return (
      <div className="mx-auto max-w-2xl">
        <IconButton label="Back" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </IconButton>
        <div className="mt-6">
          <EmptyState
            emoji="🌑"
            title={missing ? 'Profile not found' : 'Could not load this profile'}
            description={
              missing
                ? 'This account may have been removed, or the link is wrong.'
                : 'Something went wrong on the way. Check your connection and try again.'
            }
            actionLabel="Back to discover"
            onAction={() => navigate('/')}
          />
        </div>
      </div>
    )
  }

  const interests = CATEGORIES.filter((category) =>
    profile.interests.includes(category.id),
  )

  async function handleLike() {
    if (!profile || liking) return
    setLiking(true)
    try {
      const result = await api.toggleLike(profile.id)
      setProfile({
        ...profile,
        likedByMe: result.liked,
        likesCount: result.likes,
      })
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Could not update this like',
        'error',
      )
    } finally {
      setLiking(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <header className="flex items-center justify-between gap-3">
        <IconButton label="Back" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </IconButton>
        <Pill>@{profile.handle}</Pill>
      </header>

      <section className="card mt-4 overflow-hidden">
        <div className="flex items-start gap-4 p-5">
          <Avatar user={profile} size="lg" className="h-20 w-20 text-3xl" />
          <div className="min-w-0 flex-1">
            <h1 className="text-[24px] font-extrabold leading-tight tracking-tight text-ink">
              {profile.displayName}
            </h1>
            <p className="mt-0.5 text-[12px] text-muted">@{profile.handle}</p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 text-brand" />
                {profile.locationLabel}
              </span>
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3 w-3 text-brand" />
                Joined {joinedLabel(profile.createdAt)}
              </span>
            </div>
          </div>
        </div>

        <p className="border-t border-line px-5 py-4 text-[12.5px] leading-relaxed text-ink">
          {profile.bio || 'This member has not written a bio yet.'}
        </p>

        <div className="grid grid-cols-2 gap-px border-t border-line bg-line">
          <div className="bg-card p-4">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted">
              Likes
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-[16px] font-extrabold text-ink">
              <Heart className="h-4 w-4 text-danger" />
              {profile.likesCount.toLocaleString()}
            </p>
          </div>
          <div className="bg-card p-4">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted">
              Profile views
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-[16px] font-extrabold text-ink">
              <Eye className="h-4 w-4 text-brand" />
              {profile.viewsCount.toLocaleString()}
            </p>
          </div>
        </div>
      </section>

      <div className="mt-4">
        <Button
          full
          size="lg"
          variant={profile.likedByMe ? 'secondary' : 'primary'}
          onClick={() => void handleLike()}
          disabled={liking}
        >
          {liking ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Heart
              className={clsx(
                'h-4 w-4',
                profile.likedByMe ? 'fill-danger text-danger' : '',
              )}
            />
          )}
          {profile.likedByMe ? 'Liked — tap to remove' : 'Like this profile'}
        </Button>
        <p className="mt-2 text-center text-[10.5px] text-disabled">
          Likes are public and count towards profile achievements.
        </p>
      </div>

      {interests.length > 0 ? (
        <section className="card mt-4 p-5">
          <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
            Interests
          </h2>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {interests.map((category) => (
              <span
                key={category.id}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-input px-2.5 py-1.5 text-[11px] font-semibold text-muted"
              >
                <span>{category.emoji}</span>
                {category.label}
              </span>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}

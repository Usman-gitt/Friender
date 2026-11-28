import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  Eye,
  Heart,
  Loader2,
  MapPin,
  MessageSquare,
  UserMinus,
  UserPlus,
  UsersRound,
  X,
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
  const [friendBusy, setFriendBusy] = useState(false)
  const [confirmUnfriend, setConfirmUnfriend] = useState(false)
  const [messaging, setMessaging] = useState(false)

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

  async function handleFriend(
    action: 'request' | 'cancel' | 'accept' | 'decline' | 'unfriend',
  ) {
    if (!profile || friendBusy) return
    setFriendBusy(true)
    try {
      if (action === 'request') {
        await api.requestFriend(profile.id)
        notify('Friend request sent 🤝')
      } else if (action === 'cancel') {
        await api.removeFriend(profile.id)
        notify('Friend request cancelled')
      } else if (action === 'unfriend') {
        await api.removeFriend(profile.id)
        notify(`You and ${profile.displayName.split(' ')[0]} are no longer friends`)
      } else {
        if (!profile.friendRequestId) {
          throw new Error('This friend request is no longer available')
        }
        await api.decideFriendRequest(profile.friendRequestId, action)
        notify(
          action === 'accept'
            ? `You and ${profile.displayName.split(' ')[0]} are friends now 🎉`
            : 'Friend request declined',
        )
      }
      setProfile(await api.publicUser(profile.id))
      setConfirmUnfriend(false)
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Could not update this friendship',
        'error',
      )
    } finally {
      setFriendBusy(false)
    }
  }

  async function openMessages() {
    if (!profile || messaging) return
    setMessaging(true)
    try {
      const conversation = await api.startConversation(profile.id)
      navigate(`/messages/${conversation.id}`)
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Could not open the conversation',
        'error',
      )
    } finally {
      setMessaging(false)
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

        <div className="grid grid-cols-3 gap-px border-t border-line bg-line">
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
              Views
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-[16px] font-extrabold text-ink">
              <Eye className="h-4 w-4 text-brand" />
              {profile.viewsCount.toLocaleString()}
            </p>
          </div>
          <div className="bg-card p-4">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted">
              Friends
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-[16px] font-extrabold text-ink">
              <UsersRound className="h-4 w-4 text-brand" />
              {profile.friendsCount.toLocaleString()}
            </p>
          </div>
        </div>
      </section>

      <div className="mt-4 space-y-2">
        {confirmUnfriend ? (
          <div className="flex gap-2">
            <Button variant="secondary" full onClick={() => setConfirmUnfriend(false)}>
              Keep friend
            </Button>
            <Button
              variant="danger"
              full
              onClick={() => void handleFriend('unfriend')}
              disabled={friendBusy}
            >
              {friendBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserMinus className="h-4 w-4" />}
              Remove
            </Button>
          </div>
        ) : profile.friendship === 'friends' ? (
          <div className="flex gap-2">
            <Button full size="lg" onClick={() => void openMessages()} disabled={messaging}>
              {messaging ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <MessageSquare className="h-4 w-4" />
              )}
              Message
            </Button>
            <Button
              variant="secondary"
              onClick={() => setConfirmUnfriend(true)}
              aria-label="Remove friend"
              title="Remove friend"
              className="w-12 shrink-0 px-0"
            >
              <UserMinus className="h-4 w-4" />
            </Button>
          </div>
        ) : profile.friendship === 'incoming' ? (
          <div className="flex gap-2">
            <Button
              full
              size="lg"
              onClick={() => void handleFriend('accept')}
              disabled={friendBusy}
            >
              {friendBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Accept friend request
            </Button>
            <Button
              variant="secondary"
              onClick={() => void handleFriend('decline')}
              disabled={friendBusy}
              aria-label="Decline friend request"
              title="Decline"
              className="w-12 shrink-0 px-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ) : profile.friendship === 'outgoing' ? (
          <Button
            full
            size="lg"
            variant="secondary"
            onClick={() => void handleFriend('cancel')}
            disabled={friendBusy}
          >
            {friendBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Clock className="h-4 w-4 text-brand" />
            )}
            Friend request sent — tap to cancel
          </Button>
        ) : (
          <Button
            full
            size="lg"
            onClick={() => void handleFriend('request')}
            disabled={friendBusy}
          >
            {friendBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            Add friend
          </Button>
        )}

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
        <p className="text-center text-[10.5px] text-disabled">
          {profile.friendship === 'friends'
            ? 'Friends can message each other privately and invite each other to plans.'
            : 'Likes are public and count towards profile achievements.'}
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

import { useEffect, useState } from 'react'
import { Check, Loader2, Send, UserPlus, X } from 'lucide-react'
import clsx from 'clsx'
import { Avatar } from './Avatar'
import { Button } from './ui'
import { api } from '../lib/api'
import { categoryById } from '../lib/categories'
import { formatPlanTime } from '../lib/format'
import { useApp } from '../lib/store'
import type { FriendSummary, PlanDetail } from '../lib/types'

/**
 * Send a plan invite to friends over direct messages. The invite arrives as a
 * rich card in the friend's Messages thread and never exposes the exact pin.
 */
export function InviteFriends({
  plan,
  onClose,
}: {
  plan: PlanDetail
  onClose: () => void
}) {
  const { me, notify } = useApp()
  const [friends, setFriends] = useState<FriendSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState<string | null>(null)
  const [sent, setSent] = useState<string[]>([])

  useEffect(() => {
    let alive = true
    api
      .friends()
      .then((rows) => {
        if (!alive) return
        setFriends(rows)
      })
      .catch((err: unknown) => {
        if (!alive) return
        setFriends([])
        setError(err instanceof Error ? err.message : 'Could not load your friends')
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  const memberIds = new Set([
    plan.hostId,
    ...plan.members.map((member) => member.id),
    ...plan.joinRequests.map((member) => member.id),
  ])
  const candidates = (friends ?? []).filter(
    (friend) => !memberIds.has(friend.id) && friend.id !== me?.id,
  )

  async function invite(friend: FriendSummary) {
    if (sending) return
    setSending(friend.id)
    try {
      const conversation = await api.startConversation(friend.id)
      await api.sendDirectMessage(conversation.id, { planId: plan.id })
      setSent((current) => [...current, friend.id])
      notify(`Invite sent to ${friend.displayName.split(' ')[0]} 📅`)
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Could not send the invite',
        'error',
      )
    } finally {
      setSending(null)
    }
  }

  const category = categoryById(plan.categoryId)

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/40 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-friends-title"
        className="card w-full max-w-md p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand">
              Private message
            </p>
            <h2
              id="invite-friends-title"
              className="mt-1 flex items-center gap-2 text-[18px] font-extrabold leading-tight tracking-tight text-ink"
            >
              <UserPlus className="h-4 w-4 text-brand" />
              Invite friends
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite dialog"
            className="press grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-input text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-line bg-input p-3">
          <span
            className={clsx(
              'grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-xl ring-1 ring-line',
              category.tile,
            )}
          >
            {category.emoji}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-bold text-ink">{plan.title}</p>
            <p className="truncate text-[10.5px] text-muted">
              {formatPlanTime(plan.startsAt)} · {plan.city}
            </p>
          </div>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Each friend gets the invite in your private chat. They can open the plan
          and ask to join — your exact meeting point stays private.
        </p>

        <div className="mt-3 max-h-[46vh] space-y-1.5 overflow-y-auto">
          {friends === null ? (
            <div className="flex items-center gap-2 rounded-xl border border-line bg-input p-3 text-[11.5px] text-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading your friends…
            </div>
          ) : candidates.length === 0 ? (
            <p className="rounded-xl border border-line bg-input p-3 text-[11.5px] leading-relaxed text-muted">
              {error ??
                (friends.length === 0
                  ? 'You have no friends yet. Add someone from their profile first.'
                  : 'Everyone you know is already going to this plan.')}
            </p>
          ) : (
            candidates.map((friend) => {
              const alreadySent = sent.includes(friend.id)
              return (
                <div
                  key={friend.id}
                  className="flex items-center gap-2.5 rounded-xl border border-line bg-card p-2.5"
                >
                  <Avatar user={friend} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-semibold text-ink">
                      {friend.displayName}
                    </p>
                    <p className="truncate text-[10px] text-muted">@{friend.handle}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={alreadySent ? 'secondary' : 'primary'}
                    onClick={() => void invite(friend)}
                    disabled={sending !== null || alreadySent}
                    aria-label={
                      alreadySent ? `Invite sent to ${friend.displayName}` : `Invite ${friend.displayName}`
                    }
                  >
                    {sending === friend.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : alreadySent ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    {alreadySent ? 'Sent' : 'Invite'}
                  </Button>
                </div>
              )
            })
          )}
        </div>

        <Button variant="secondary" full className="mt-4" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  )
}

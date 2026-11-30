import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  Inbox,
  Loader2,
  MessageSquare,
  Search,
  Send,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react'
import clsx from 'clsx'
import { Avatar } from '../components/Avatar'
import { CrewderAvatar } from '../components/CrewderAvatar'
import { Button, IconButton } from '../components/ui'
import { api, getAccessToken } from '../lib/api'
import { categoryById } from '../lib/categories'
import { formatPlanTime, formatRelative } from '../lib/format'
import { useApp } from '../lib/store'
import type {
  Crewder,
  CrewderInviteEmbed,
  DirectConversation,
  DirectMessage,
  FriendRequest,
  FriendRequestsResponse,
  FriendSummary,
  Plan,
  PlanInvite,
} from '../lib/types'

type Tab = 'chats' | 'friends' | 'requests'

function mergeMessage(
  current: DirectMessage[],
  incoming: DirectMessage,
): DirectMessage[] {
  const index = current.findIndex((message) => message.id === incoming.id)
  if (index === -1) return [...current, incoming]
  const next = current.slice()
  next[index] = incoming
  return next
}

function listTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  if (sameDay) {
    return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  }
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  }
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

function threadTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function previewText(message: DirectMessage | null): string {
  if (!message) return 'Say hi 👋'
  if (message.kind === 'invite') {
    return message.plan ? `📅 Invite · ${message.plan.title}` : '📅 Plan invite'
  }
  if (message.kind === 'crewder') {
    return message.crewder ? `🫂 CREWDER · ${message.crewder.name}` : '🫂 CREWDER invite'
  }
  return message.body
}

function InviteEmbed({ invite, mine }: { invite: PlanInvite; mine: boolean }) {
  const category = categoryById(invite.categoryId)
  return (
    <Link
      to={`/plan/${invite.id}`}
      className={clsx(
        'mt-1.5 block w-full max-w-[320px] rounded-2xl border p-3 text-left transition',
        mine
          ? 'border-white/25 bg-white/10 text-white hover:bg-white/15'
          : 'border-brand/25 bg-card text-ink shadow-sm hover:border-brand/50 hover:shadow-md',
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={clsx(
            'grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-xl ring-1',
            category.tile,
            mine ? 'ring-white/20' : 'ring-line',
          )}
        >
          {category.emoji}
        </span>
        <div className="min-w-0">
          <p
            className={clsx(
              'text-[9px] font-bold uppercase tracking-[0.16em]',
              mine ? 'text-white/70' : 'text-brand',
            )}
          >
            Plan invite
          </p>
          <p className="mt-0.5 truncate text-[13px] font-bold">{invite.title}</p>
        </div>
      </div>
      <p
        className={clsx(
          'mt-2 text-[10.5px] leading-relaxed',
          mine ? 'text-white/75' : 'text-muted',
        )}
      >
        {formatPlanTime(invite.startsAt)} · {[invite.city, invite.country].filter(Boolean).join(', ')}
      </p>
      <div
        className={clsx(
          'mt-2 flex items-center justify-between gap-2 border-t pt-2 text-[10px] font-semibold',
          mine ? 'border-white/20 text-white/80' : 'border-line text-muted',
        )}
      >
        <span>
          {invite.memberCount}/{invite.maxPeople} going · host {invite.host.displayName}
        </span>
        <span className={mine ? 'text-white' : 'text-brand'}>View →</span>
      </div>
    </Link>
  )
}

function CrewderEmbed({
  invite,
  mine,
}: {
  invite: CrewderInviteEmbed
  mine: boolean
}) {
  return (
    <Link
      to={`/crewder/${invite.id}`}
      className={clsx(
        'mt-1.5 block w-full max-w-[320px] rounded-2xl border p-3 text-left transition',
        mine
          ? 'border-white/25 bg-white/10 text-white hover:bg-white/15'
          : 'border-brand/25 bg-card text-ink shadow-sm hover:border-brand/50 hover:shadow-md',
      )}
    >
      <div className="flex items-center gap-2.5">
        <CrewderAvatar badge={invite.badge} size="sm" />
        <div className="min-w-0">
          <p
            className={clsx(
              'text-[9px] font-bold uppercase tracking-[0.16em]',
              mine ? 'text-white/70' : 'text-brand',
            )}
          >
            CREWDER invite
          </p>
          <p className="mt-0.5 truncate text-[13px] font-bold">{invite.name}</p>
        </div>
      </div>
      <p
        className={clsx(
          'mt-2 text-[10.5px] leading-relaxed',
          mine ? 'text-white/75' : 'text-muted',
        )}
      >
        {invite.memberCount}/{invite.maxMembers} members ·{' '}
        {invite.visibility === 'open' ? 'Open to everyone' : 'Invite only'}
      </p>
      <div
        className={clsx(
          'mt-2 flex items-center justify-between gap-2 border-t pt-2 text-[10px] font-semibold',
          mine ? 'border-white/20 text-white/80' : 'border-line text-muted',
        )}
      >
        <span>Owner @{invite.owner.handle}</span>
        <span className={mine ? 'text-white' : 'text-brand'}>Open →</span>
      </div>
    </Link>
  )
}

function PlanPicker({
  onPick,
  onClose,
}: {
  onPick: (plan: Plan) => void
  onClose: () => void
}) {
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    Promise.all([api.myPlans('hosting'), api.myPlans('going')])
      .then(([hosting, going]) => {
        if (!alive) return
        const map = new Map<string, Plan>()
        for (const plan of [...hosting, ...going]) {
          if (plan.status === 'open' || plan.status === 'full') map.set(plan.id, plan)
        }
        setPlans(
          [...map.values()].sort(
            (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
          ),
        )
      })
      .catch((err: unknown) => {
        if (!alive) return
        setPlans([])
        setError(err instanceof Error ? err.message : 'Could not load your plans')
      })
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="border-t border-line bg-input/70 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
          Invite to a plan
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close plan picker"
          className="press grid h-7 w-7 place-items-center rounded-full border border-line bg-card text-muted hover:text-ink"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {plans === null ? (
        <div className="flex items-center gap-2 rounded-xl border border-line bg-card p-3 text-[11.5px] text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading your plans…
        </div>
      ) : plans.length === 0 ? (
        <p className="rounded-xl border border-line bg-card p-3 text-[11.5px] leading-relaxed text-muted">
          {error ?? 'You need an active plan you host or joined before you can invite anyone.'}
        </p>
      ) : (
        <ul className="max-h-52 space-y-1.5 overflow-y-auto">
          {plans.map((plan) => {
            const category = categoryById(plan.categoryId)
            return (
              <li key={plan.id}>
                <button
                  type="button"
                  onClick={() => onPick(plan)}
                  className="press flex w-full items-center gap-2.5 rounded-xl border border-line bg-card p-2.5 text-left hover:border-brand/40"
                >
                  <span
                    className={clsx(
                      'grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-lg ring-1 ring-line',
                      category.tile,
                    )}
                  >
                    {category.emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-bold text-ink">
                      {plan.title}
                    </span>
                    <span className="block truncate text-[10px] text-muted">
                      {formatRelative(plan.startsAt)} · {plan.city}
                    </span>
                  </span>
                  <CalendarPlus className="h-4 w-4 shrink-0 text-brand" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function CrewderPicker({
  onPick,
  onClose,
}: {
  onPick: (crewder: Crewder) => void
  onClose: () => void
}) {
  const [crewders, setCrewders] = useState<Crewder[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    api
      .crewders({ scope: 'mine' })
      .then((rows) => {
        if (alive) setCrewders(rows.filter((row) => row.canManage))
      })
      .catch((err: unknown) => {
        if (!alive) return
        setCrewders([])
        setError(err instanceof Error ? err.message : 'Could not load your CREWDERs')
      })
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="border-t border-line bg-input/70 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
          Invite to your CREWDER
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close CREWDER picker"
          className="press grid h-7 w-7 place-items-center rounded-full border border-line bg-card text-muted hover:text-ink"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {crewders === null ? (
        <div className="flex items-center gap-2 rounded-xl border border-line bg-card p-3 text-[11.5px] text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading your CREWDERs…
        </div>
      ) : crewders.length === 0 ? (
        <p className="rounded-xl border border-line bg-card p-3 text-[11.5px] leading-relaxed text-muted">
          {error ?? 'Only CREWDER owners can send crew invites. Create a CREWDER first.'}
        </p>
      ) : (
        <ul className="max-h-52 space-y-1.5 overflow-y-auto">
          {crewders.map((crewder) => (
            <li key={crewder.id}>
              <button
                type="button"
                onClick={() => onPick(crewder)}
                className="press flex w-full items-center gap-2.5 rounded-xl border border-line bg-card p-2.5 text-left hover:border-brand/40"
              >
                <CrewderAvatar badge={crewder.badge} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-bold text-ink">
                    {crewder.name}
                  </span>
                  <span className="block truncate text-[10px] text-muted">
                    {crewder.memberCount}/{crewder.maxMembers} members ·{' '}
                    {crewder.visibility === 'open' ? 'Open' : 'Invite only'}
                  </span>
                </span>
                <UserPlus className="h-4 w-4 shrink-0 text-brand" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function DirectThread({
  conversation,
  onBack,
  onRead,
}: {
  conversation: DirectConversation
  onBack: () => void
  onRead: () => void
}) {
  const { me, notify, clearConversationUnread } = useApp()

  const [messages, setMessages] = useState<DirectMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [connected, setConnected] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [inviteTab, setInviteTab] = useState<'plans' | 'crewder'>('plans')

  const socketRef = useRef<WebSocket | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const canMessage = conversation.canMessage

  useEffect(() => {
    let alive = true

    api
      .directMessages(conversation.id)
      .then((history) => {
        if (!alive) return
        setMessages(history)
        setLoading(false)
        clearConversationUnread(conversation.id)
        onRead()
        void api.markConversationRead(conversation.id).catch(() => undefined)
      })
      .catch((error: unknown) => {
        if (!alive) return
        setMessages([])
        setLoading(false)
        notify(
          error instanceof Error ? error.message : 'Could not load this conversation',
          'error',
        )
      })

    return () => {
      alive = false
    }
  }, [conversation.id, notify, clearConversationUnread, onRead])

  useEffect(() => {
    const token = getAccessToken()
    if (!token) return
    const accessToken: string = token

    let stopped = false
    let retry: number | null = null

    function connect() {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const socket = new WebSocket(
        `${protocol}//${window.location.host}/ws/dm/${conversation.id}/?token=${encodeURIComponent(accessToken)}`,
      )
      socketRef.current = socket

      socket.onopen = () => setConnected(true)

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as {
            type?: string
            message?: DirectMessage | string
          }
          if (data.type === 'message' && data.message && typeof data.message !== 'string') {
            const message = data.message as DirectMessage
            setMessages((current) => mergeMessage(current, message))
            if (message.authorId !== me?.id) {
              clearConversationUnread(conversation.id)
              onRead()
              void api.markConversationRead(conversation.id).catch(() => undefined)
            }
          } else if (data.type === 'error' && typeof data.message === 'string') {
            notify(data.message, 'error')
          }
        } catch {
          // Ignore frames we cannot parse.
        }
      }

      socket.onclose = (event) => {
        setConnected(false)
        socketRef.current = null
        if (stopped || [4401, 4403, 4404].includes(event.code)) return
        retry = window.setTimeout(connect, 2500)
      }
    }

    connect()

    return () => {
      stopped = true
      if (retry !== null) window.clearTimeout(retry)
      const socket = socketRef.current
      socketRef.current = null
      if (!socket) return
      if (socket.readyState === WebSocket.CONNECTING) {
        socket.addEventListener('open', () => socket.close(1000, 'Leaving chat'), {
          once: true,
        })
      } else if (socket.readyState === WebSocket.OPEN) {
        socket.close(1000, 'Leaving chat')
      }
    }
  }, [conversation.id, me?.id, notify, clearConversationUnread, onRead])

  useEffect(() => {
    const node = listRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages, loading])

  const send = useCallback(
    async (
      body: string,
      invite?: { planId?: string; crewderId?: string },
    ): Promise<boolean> => {
      const socket = socketRef.current
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ body, ...invite }))
        return true
      }

      setSending(true)
      try {
        const message = await api.sendDirectMessage(conversation.id, {
          body,
          ...invite,
        })
        setMessages((current) => mergeMessage(current, message))
        return true
      } catch (error) {
        notify(
          error instanceof Error ? error.message : 'Could not send the message',
          'error',
        )
        return false
      } finally {
        setSending(false)
      }
    },
    [conversation.id, notify],
  )

  async function submit() {
    const body = draft.trim()
    if (!body || sending || !canMessage) return
    setDraft('')
    const ok = await send(body)
    if (!ok) setDraft(body)
  }

  async function pickPlan(plan: Plan) {
    setPickerOpen(false)
    const note = draft.trim()
    const ok = await send(note, { planId: plan.id })
    if (ok) {
      setDraft('')
      notify(`Invite sent to ${conversation.other.displayName.split(' ')[0]} 📅`)
    }
  }

  async function pickCrewder(crewder: Crewder) {
    setPickerOpen(false)
    const note = draft.trim()
    const ok = await send(note, { crewderId: crewder.id })
    if (ok) {
      setDraft('')
      notify(`CREWDER invite sent to ${conversation.other.displayName.split(' ')[0]} 🫂`)
    }
  }

  const canSend = draft.trim().length > 0 && !sending && canMessage

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2.5 border-b border-line p-3">
        <IconButton label="Back to conversations" className="md:hidden" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
        </IconButton>
        <Link to={`/user/${conversation.other.id}`} className="press">
          <Avatar user={conversation.other} size="md" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link
            to={`/user/${conversation.other.id}`}
            className="block truncate text-[13.5px] font-bold text-ink hover:underline"
          >
            {conversation.other.displayName}
          </Link>
          <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
            @{conversation.other.handle}
            <span
              className={clsx(
                'inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider',
                canMessage
                  ? 'border-success/25 bg-success/10 text-success'
                  : 'border-line bg-badge text-muted',
              )}
            >
              <span
                className={clsx(
                  'h-1.5 w-1.5 rounded-full',
                  connected ? 'bg-success' : 'bg-disabled',
                )}
              />
              {canMessage ? 'friends' : 'read only'}
            </span>
          </p>
        </div>
      </div>

      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((item) => (
              <div key={item} className="flex animate-pulse items-start gap-2.5">
                <div className="h-8 w-8 rounded-full bg-input" />
                <div className="flex-1 space-y-2">
                  <div className="h-2.5 w-24 rounded-full bg-input" />
                  <div className="h-8 w-3/5 rounded-2xl bg-input" />
                </div>
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto max-w-sm rounded-2xl border border-line bg-input p-4 text-center">
            <p className="text-2xl">💬</p>
            <p className="mt-2 text-[13px] font-bold text-ink">
              This is the start of your chat with {conversation.other.displayName.split(' ')[0]}
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
              Say hi, make a plan, or send an invite to one of your events.
            </p>
          </div>
        ) : (
          messages.map((message) => {
            const mine = message.authorId === me?.id
            return (
              <div
                key={message.id}
                className={clsx('flex items-start gap-2.5', mine && 'flex-row-reverse')}
              >
                <Avatar user={message.author} size="sm" />
                <div className={clsx('min-w-0 max-w-[82%]', mine && 'text-right')}>
                  <div
                    className={clsx(
                      'flex flex-wrap items-center gap-1.5 text-[10.5px]',
                      mine && 'justify-end',
                    )}
                  >
                    <span className="font-semibold text-ink">
                      {mine ? 'You' : message.author.displayName}
                    </span>
                    <span className="text-disabled">{threadTime(message.createdAt)}</span>
                  </div>
                  {message.kind === 'invite' && message.plan ? (
                    <InviteEmbed invite={message.plan} mine={mine} />
                  ) : message.kind === 'crewder' && message.crewder ? (
                    <CrewderEmbed invite={message.crewder} mine={mine} />
                  ) : (
                    <p
                      className={clsx(
                        'mt-1 inline-block whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-left text-[12.5px] leading-relaxed',
                        mine ? 'bg-brand text-white' : 'bg-input text-ink',
                      )}
                    >
                      {message.body}
                    </p>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>

      {!canMessage ? (
        <p className="border-t border-line bg-input px-4 py-2.5 text-center text-[11px] leading-relaxed text-muted">
          You are no longer friends. The history stays here, but new messages are
          blocked unless you become friends again.
        </p>
      ) : null}

      {pickerOpen && canMessage ? (
        <div>
          <div className="flex gap-1 border-b border-line bg-input/40 p-2">
            {(['plans', 'crewder'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setInviteTab(tab)}
                className={clsx(
                  'press flex-1 rounded-lg px-2 py-1.5 text-[10.5px] font-bold',
                  inviteTab === tab
                    ? 'bg-brand text-white'
                    : 'text-muted hover:bg-card hover:text-ink',
                )}
              >
                {tab === 'plans' ? 'Plan invite' : 'CREWDER invite'}
              </button>
            ))}
          </div>
          {inviteTab === 'plans' ? (
            <PlanPicker
              onPick={(plan) => void pickPlan(plan)}
              onClose={() => setPickerOpen(false)}
            />
          ) : (
            <CrewderPicker
              onPick={(crewder) => void pickCrewder(crewder)}
              onClose={() => setPickerOpen(false)}
            />
          )}
        </div>
      ) : null}

      <form
        className="flex items-center gap-2 border-t border-line p-3"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <button
          type="button"
          onClick={() => setPickerOpen((open) => !open)}
          disabled={!canMessage}
          aria-label="Invite to a plan"
          title="Invite to a plan"
          className="press grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-card text-brand hover:border-brand/40 hover:bg-input disabled:cursor-not-allowed disabled:opacity-40"
        >
          <CalendarPlus className="h-4 w-4" />
        </button>
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={2000}
          disabled={!canMessage}
          placeholder={canMessage ? `Message ${conversation.other.displayName.split(' ')[0]}…` : 'Messaging is blocked'}
          aria-label="Message"
          className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-input px-3.5 text-[13px] text-ink outline-none transition placeholder:text-disabled focus:border-brand focus:bg-card focus:ring-4 focus:ring-brand/10 disabled:cursor-not-allowed"
        />
        <Button type="submit" disabled={!canSend} aria-label="Send message">
          {sending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">Send</span>
        </Button>
      </form>
      {draft.length > 1800 ? (
        <p className="px-4 pb-2 text-right text-[10px] text-muted">{draft.length}/2000</p>
      ) : null}
    </div>
  )
}

export function Messages() {
  const { conversationId } = useParams<{ conversationId?: string }>()
  const navigate = useNavigate()
  const {
    inboxVersion,
    unreadTotal,
    syncUnread,
    clearConversationUnread,
    notify,
  } = useApp()

  const [conversations, setConversations] = useState<DirectConversation[]>([])
  const [requests, setRequests] = useState<FriendRequestsResponse>({
    incoming: [],
    outgoing: [],
  })
  const [friends, setFriends] = useState<FriendSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('chats')
  const [search, setSearch] = useState('')
  const [busyRequest, setBusyRequest] = useState<string | null>(null)
  const [startingWith, setStartingWith] = useState<string | null>(null)
  const loadedRef = useRef(false)

  useEffect(() => {
    let alive = true
    if (!loadedRef.current) setLoading(true)

    Promise.all([api.conversations(), api.friendRequests(), api.friends()])
      .then(([rows, incoming, friendRows]) => {
        if (!alive) return
        setConversations(rows)
        setRequests(incoming)
        setFriends(friendRows)
        syncUnread(
          rows.map((row) =>
            row.id === conversationId ? { ...row, unreadCount: 0 } : row,
          ),
        )
        if (conversationId) clearConversationUnread(conversationId)
        loadedRef.current = true
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (!alive) return
        setLoading(false)
        notify(
          error instanceof Error ? error.message : 'Could not load your messages',
          'error',
        )
      })

    return () => {
      alive = false
    }
  }, [inboxVersion, conversationId, syncUnread, clearConversationUnread, notify])

  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === conversationId) ?? null,
    [conversations, conversationId],
  )

  const markActiveRead = useCallback(() => {
    if (!conversationId) return
    setConversations((current) =>
      current.map((row) =>
        row.id === conversationId ? { ...row, unreadCount: 0 } : row,
      ),
    )
  }, [conversationId])

  const query = search.trim().toLowerCase()

  const visibleConversations = useMemo(
    () =>
      conversations.filter((conversation) => {
        if (!query) return true
        return (
          conversation.other.displayName.toLowerCase().includes(query) ||
          conversation.other.handle.toLowerCase().includes(query)
        )
      }),
    [conversations, query],
  )

  const visibleFriends = useMemo(
    () =>
      friends.filter((friend) => {
        if (!query) return true
        return (
          friend.displayName.toLowerCase().includes(query) ||
          friend.handle.toLowerCase().includes(query)
        )
      }),
    [friends, query],
  )

  const visibleIncoming = useMemo(
    () =>
      requests.incoming.filter((request) => {
        if (!query) return true
        return (
          request.user.displayName.toLowerCase().includes(query) ||
          request.user.handle.toLowerCase().includes(query)
        )
      }),
    [requests.incoming, query],
  )

  async function decide(request: FriendRequest, action: 'accept' | 'decline') {
    if (busyRequest) return
    setBusyRequest(request.id)
    try {
      await api.decideFriendRequest(request.id, action)
      notify(
        action === 'accept'
          ? `You and ${request.user.displayName.split(' ')[0]} are friends now 🎉`
          : 'Friend request declined',
      )
      setRequests((current) => ({
        ...current,
        incoming: current.incoming.filter((row) => row.id !== request.id),
      }))
      if (action === 'accept') {
        setFriends(await api.friends())
      }
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Could not update the request',
        'error',
      )
    } finally {
      setBusyRequest(null)
    }
  }

  async function cancelOutgoing(request: FriendRequest) {
    if (busyRequest) return
    setBusyRequest(request.id)
    try {
      await api.removeFriend(request.user.id)
      setRequests((current) => ({
        ...current,
        outgoing: current.outgoing.filter((row) => row.id !== request.id),
      }))
      notify('Friend request cancelled')
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Could not cancel the request',
        'error',
      )
    } finally {
      setBusyRequest(null)
    }
  }

  async function openChat(friend: FriendSummary) {
    if (startingWith) return
    setStartingWith(friend.id)
    try {
      const conversation = await api.startConversation(friend.id)
      setConversations((current) => {
        if (current.some((row) => row.id === conversation.id)) return current
        return [conversation, ...current]
      })
      navigate(`/messages/${conversation.id}`)
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Could not open the conversation',
        'error',
      )
    } finally {
      setStartingWith(null)
    }
  }

  const tabs: Array<{ id: Tab; label: string; count?: number }> = [
    { id: 'chats', label: 'Chats', count: conversations.length },
    { id: 'friends', label: 'Friends', count: friends.length },
    {
      id: 'requests',
      label: 'Requests',
      count: requests.incoming.length,
    },
  ]

  return (
    <div className="mx-auto max-w-5xl">
      <div className="card flex h-[calc(100dvh-7.5rem)] min-h-[520px] overflow-hidden md:h-[calc(100dvh-9.5rem)]">
        <aside
          className={clsx(
            'flex w-full shrink-0 flex-col border-line md:w-[300px] md:border-r',
            conversationId && 'hidden md:flex',
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h1 className="flex items-center gap-2 text-[15px] font-extrabold tracking-tight text-ink">
              <MessageSquare className="h-4 w-4 text-brand" />
              Messages
            </h1>
            {unreadTotal > 0 ? (
              <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">
                {unreadTotal} new
              </span>
            ) : null}
          </div>

          <div className="flex gap-1 border-b border-line px-2 py-2">
            {tabs.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => {
                  setTab(entry.id)
                }}
                className={clsx(
                  'press flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold',
                  tab === entry.id
                    ? 'bg-brand text-white'
                    : 'text-muted hover:bg-input hover:text-ink',
                )}
              >
                {entry.label}
                {entry.count ? (
                  <span
                    className={clsx(
                      'rounded-full px-1.5 text-[9px]',
                      tab === entry.id ? 'bg-white/20' : 'bg-badge',
                    )}
                  >
                    {entry.count}
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          <div className="border-b border-line p-2.5">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-disabled" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={tab === 'chats' ? 'Find a conversation' : 'Find a friend'}
                aria-label="Search"
                className="h-9 w-full rounded-xl border border-line bg-input pl-8 pr-3 text-[12px] text-ink outline-none transition placeholder:text-disabled focus:border-brand focus:bg-card focus:ring-4 focus:ring-brand/10"
              />
            </label>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {loading ? (
              <div className="space-y-1 p-2">
                {[0, 1, 2, 3].map((item) => (
                  <div key={item} className="flex animate-pulse items-center gap-2.5 p-2">
                    <div className="h-11 w-11 rounded-full bg-input" />
                    <div className="flex-1 space-y-2">
                      <div className="h-2.5 w-2/5 rounded-full bg-input" />
                      <div className="h-2 w-3/5 rounded-full bg-input" />
                    </div>
                  </div>
                ))}
              </div>
            ) : tab === 'chats' ? (
              visibleConversations.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <p className="text-2xl">📨</p>
                  <p className="mt-2 text-[12.5px] font-bold text-ink">
                    {query ? 'No conversations match' : 'No conversations yet'}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    {friends.length > 0
                      ? 'Pick a friend and say hi.'
                      : 'Add a friend from their profile to start messaging.'}
                  </p>
                  {friends.length > 0 ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-3"
                      onClick={() => setTab('friends')}
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Find a friend
                    </Button>
                  ) : null}
                </div>
              ) : (
                <ul className="space-y-0.5">
                  {visibleConversations.map((conversation) => {
                    const active = conversation.id === conversationId
                    const unread = conversation.unreadCount
                    return (
                      <li key={conversation.id}>
                        <button
                          type="button"
                          onClick={() => navigate(`/messages/${conversation.id}`)}
                          className={clsx(
                            'press flex w-full items-center gap-2.5 rounded-xl p-2 text-left',
                            active ? 'bg-brand/10' : 'hover:bg-input',
                          )}
                        >
                          <Avatar user={conversation.other} size="md" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline justify-between gap-2">
                              <span
                                className={clsx(
                                  'truncate text-[12.5px]',
                                  unread > 0 ? 'font-extrabold text-ink' : 'font-semibold text-ink',
                                )}
                              >
                                {conversation.other.displayName}
                              </span>
                              <span className="shrink-0 text-[9.5px] text-disabled">
                                {listTime(conversation.lastMessageAt)}
                              </span>
                            </span>
                            <span className="mt-0.5 flex items-center justify-between gap-2">
                              <span
                                className={clsx(
                                  'truncate text-[11px]',
                                  unread > 0 ? 'font-semibold text-ink' : 'text-muted',
                                )}
                              >
                                {previewText(conversation.lastMessage)}
                              </span>
                              {unread > 0 ? (
                                <span className="grid h-4 min-w-4 shrink-0 place-items-center rounded-full bg-brand px-1 text-[9px] font-bold text-white">
                                  {unread > 9 ? '9+' : unread}
                                </span>
                              ) : null}
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )
            ) : tab === 'friends' ? (
              visibleFriends.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <p className="text-2xl">🫂</p>
                  <p className="mt-2 text-[12.5px] font-bold text-ink">
                    {query ? 'No friends match' : 'No friends yet'}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    Open someone’s profile and send a friend request. Once they
                    accept, you can chat here.
                  </p>
                </div>
              ) : (
                <ul className="space-y-0.5">
                  {visibleFriends.map((friend) => (
                    <li
                      key={friend.id}
                      className="flex items-center gap-2.5 rounded-xl p-2 hover:bg-input"
                    >
                      <Link to={`/user/${friend.id}`} className="press shrink-0">
                        <Avatar user={friend} size="md" />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/user/${friend.id}`}
                          className="block truncate text-[12.5px] font-semibold text-ink hover:underline"
                        >
                          {friend.displayName}
                        </Link>
                        <p className="truncate text-[10.5px] text-muted">@{friend.handle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void openChat(friend)}
                        disabled={startingWith !== null}
                        aria-label={`Message ${friend.displayName}`}
                        className="press grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-card text-brand hover:border-brand/40 hover:bg-input disabled:opacity-40"
                      >
                        {startingWith === friend.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <MessageSquare className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )
            ) : (
              <div className="space-y-4 p-1.5">
                <section>
                  <p className="flex items-center justify-between px-2 py-1 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">
                    Incoming
                    <span className="text-brand">{visibleIncoming.length}</span>
                  </p>
                  {visibleIncoming.length === 0 ? (
                    <p className="rounded-xl border border-line bg-input p-3 text-[11px] leading-relaxed text-muted">
                      No incoming friend requests right now.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {visibleIncoming.map((request) => (
                        <li
                          key={request.id}
                          className="rounded-xl border border-line bg-card p-2.5"
                        >
                          <Link
                            to={`/user/${request.user.id}`}
                            className="press flex items-center gap-2"
                          >
                            <Avatar user={request.user} size="sm" />
                            <span className="min-w-0">
                              <span className="block truncate text-[12px] font-semibold text-ink">
                                {request.user.displayName}
                              </span>
                              <span className="block truncate text-[10px] text-muted">
                                @{request.user.handle}
                              </span>
                            </span>
                          </Link>
                          <div className="mt-2 flex gap-1.5">
                            <Button
                              size="sm"
                              full
                              onClick={() => void decide(request, 'accept')}
                              disabled={busyRequest !== null}
                            >
                              {busyRequest === request.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <>
                                  <Check className="h-3.5 w-3.5" /> Accept
                                </>
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              full
                              onClick={() => void decide(request, 'decline')}
                              disabled={busyRequest !== null}
                            >
                              <X className="h-3.5 w-3.5" /> Decline
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section>
                  <p className="flex items-center justify-between px-2 py-1 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">
                    Sent
                    <span>{requests.outgoing.length}</span>
                  </p>
                  {requests.outgoing.length === 0 ? (
                    <p className="rounded-xl border border-line bg-input p-3 text-[11px] leading-relaxed text-muted">
                      Requests you send appear here until they are answered.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {requests.outgoing.map((request) => (
                        <li
                          key={request.id}
                          className="flex items-center gap-2 rounded-xl border border-line bg-card p-2.5"
                        >
                          <Avatar user={request.user} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12px] font-semibold text-ink">
                              {request.user.displayName}
                            </p>
                            <p className="text-[10px] text-muted">Waiting for an answer</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void cancelOutgoing(request)}
                            disabled={busyRequest !== null}
                            aria-label={`Cancel request to ${request.user.displayName}`}
                            className="press grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-card text-muted hover:border-danger/30 hover:text-danger disabled:opacity-40"
                          >
                            {busyRequest === request.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}
          </div>
        </aside>

        <section
          className={clsx(
            'min-w-0 flex-1 flex-col',
            conversationId ? 'flex' : 'hidden md:flex',
          )}
        >
          {conversationId ? (
            activeConversation ? (
              <DirectThread
                key={activeConversation.id}
                conversation={activeConversation}
                onBack={() => navigate('/messages')}
                onRead={markActiveRead}
              />
            ) : loading ? (
              <div className="grid flex-1 place-items-center p-6">
                <Loader2 className="h-5 w-5 animate-spin text-brand" />
              </div>
            ) : (
              <div className="grid flex-1 place-items-center p-6">
                <div className="max-w-sm text-center">
                  <p className="text-3xl">🔒</p>
                  <p className="mt-3 text-[14px] font-bold text-ink">
                    This conversation isn’t available
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                    It may belong to another account, or the link is wrong.
                  </p>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="mt-4"
                    onClick={() => navigate('/messages')}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Back to Messages
                  </Button>
                </div>
              </div>
            )
          ) : (
            <div className="grid flex-1 place-items-center p-6">
              <div className="max-w-sm text-center">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-line bg-input text-3xl">
                  💬
                </div>
                <p className="mt-4 text-[15px] font-bold text-ink">
                  Your private conversations
                </p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                  Pick a chat on the left, or open a friend’s profile and send them
                  a message. Only friends can DM each other.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setTab('friends')}>
                    <Inbox className="h-3.5 w-3.5" /> Friends
                  </Button>
                  <Button size="sm" onClick={() => setTab('requests')}>
                    <UserPlus className="h-3.5 w-3.5" /> Friend requests
                  </Button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

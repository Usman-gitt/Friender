import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, MessagesSquare, Send } from 'lucide-react'
import clsx from 'clsx'
import { Avatar } from './Avatar'
import { Button } from './ui'
import { api, getAccessToken } from '../lib/api'
import { useApp } from '../lib/store'
import type { PlanDetail, PlanMessage } from '../lib/types'

interface PlanChatProps {
  plan: PlanDetail
}

function mergeMessage(
  current: PlanMessage[],
  incoming: PlanMessage,
): PlanMessage[] {
  const index = current.findIndex((message) => message.id === incoming.id)
  if (index === -1) return [...current, incoming]
  const next = current.slice()
  next[index] = incoming
  return next
}

function messageTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * One group room per plan. Every joined member, host included, shares it.
 * History comes from REST and live messages from the plan's Channels socket.
 */
export function PlanChat({ plan }: PlanChatProps) {
  const { me, notify } = useApp()

  const [messages, setMessages] = useState<PlanMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [connected, setConnected] = useState(false)

  const socketRef = useRef<WebSocket | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  const isHost = plan.hostId === me?.id

  useEffect(() => {
    let alive = true

    api
      .messages(plan.id)
      .then((history) => {
        if (!alive) return
        setMessages(history)
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (!alive) return
        setMessages([])
        setLoading(false)
        notify(
          error instanceof Error ? error.message : 'Could not load the chat',
          'error',
        )
      })

    return () => {
      alive = false
    }
  }, [plan.id, notify])

  useEffect(() => {
    const token = getAccessToken()
    if (!token) return
    const accessToken: string = token

    let stopped = false
    let retry: number | null = null

    function connect() {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const socket = new WebSocket(
        `${protocol}//${window.location.host}/ws/plans/${plan.id}/?token=${encodeURIComponent(accessToken)}`,
      )
      socketRef.current = socket

      socket.onopen = () => setConnected(true)

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as {
            type?: string
            message?: PlanMessage | string
          }
          if (data.type === 'message' && data.message && typeof data.message !== 'string') {
            setMessages((current) => mergeMessage(current, data.message as PlanMessage))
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
        // 4401/4403/4404 mean auth or membership failed; retrying cannot help.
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
      // Closing a socket mid-handshake aborts the TCP connection, which proxies
      // report as ECONNABORTED. Wait for the handshake, then close cleanly.
      if (socket.readyState === WebSocket.CONNECTING) {
        socket.addEventListener(
          'open',
          () => socket.close(1000, 'Leaving chat'),
          { once: true },
        )
      } else if (socket.readyState === WebSocket.OPEN) {
        socket.close(1000, 'Leaving chat')
      }
    }
  }, [plan.id, notify])

  useEffect(() => {
    const node = listRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages, loading])

  const send = useCallback(async () => {
    const body = draft.trim()
    if (!body || sending) return

    const socket = socketRef.current
    setDraft('')

    // Live socket first; the server echoes the saved message back to the room.
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ body }))
      return
    }

    setSending(true)
    try {
      const message = await api.sendMessage(plan.id, body)
      setMessages((current) => mergeMessage(current, message))
    } catch (error) {
      setDraft(body)
      notify(
        error instanceof Error ? error.message : 'Could not send the message',
        'error',
      )
    } finally {
      setSending(false)
    }
  }, [draft, sending, plan.id, notify])

  const canSend = draft.trim().length > 0 && !sending

  return (
    <section className="card mt-4 overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-5 pb-3">
        <div>
          <h2 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
            <MessagesSquare className="h-3.5 w-3.5 text-brand" />
            Group chat
          </h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            Everyone going shares this room. There are no private messages.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={clsx(
              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider',
              connected
                ? 'border-success/30 bg-success/10 text-success'
                : 'border-line bg-badge text-muted',
            )}
          >
            <span
              className={clsx(
                'h-1.5 w-1.5 rounded-full',
                connected ? 'bg-success' : 'bg-disabled',
              )}
            />
            {connected ? 'live' : 'offline'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-brand/25 bg-brand/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-brand">
            host · {isHost ? 'you' : plan.host.displayName}
          </span>
        </div>
      </div>

      <div ref={listRef} className="max-h-[420px] space-y-3 overflow-y-auto p-5">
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
          <p className="rounded-xl border border-line bg-input p-3 text-[11.5px] leading-relaxed text-muted">
            No messages yet. Say hi and sort out the details together — the host
            can share the exact meeting point here.
          </p>
        ) : (
          messages.map((message) => {
            const mine = message.authorId === me?.id
            const fromHost = message.authorId === plan.hostId

            return (
              <div
                key={message.id}
                className={clsx('flex items-start gap-2.5', mine && 'flex-row-reverse')}
              >
                <Avatar user={message.author} size="sm" />
                <div className={clsx('min-w-0 max-w-[80%]', mine && 'text-right')}>
                  <div
                    className={clsx(
                      'flex flex-wrap items-center gap-1.5 text-[10.5px]',
                      mine && 'justify-end',
                    )}
                  >
                    <span className="font-semibold text-ink">
                      {mine ? 'You' : message.author.displayName}
                    </span>
                    {fromHost ? (
                      <span className="rounded-full border border-brand/25 bg-brand/10 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-brand">
                        host
                      </span>
                    ) : null}
                    <span className="text-disabled">{messageTime(message.createdAt)}</span>
                  </div>
                  <p
                    className={clsx(
                      'mt-1 inline-block whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-left text-[12.5px] leading-relaxed',
                      mine ? 'bg-brand text-white' : 'bg-input text-ink',
                    )}
                  >
                    {message.body}
                  </p>
                </div>
              </div>
            )
          })
        )}
      </div>

      <form
        className="flex items-center gap-2 border-t border-line p-3"
        onSubmit={(event) => {
          event.preventDefault()
          void send()
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={1000}
          placeholder="Message the group…"
          aria-label="Message the group"
          className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-input px-3.5 text-[13px] text-ink outline-none transition placeholder:text-disabled focus:border-brand focus:bg-card focus:ring-4 focus:ring-brand/10"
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
      {draft.length > 900 ? (
        <p className="px-4 pb-3 text-right text-[10px] text-muted">{draft.length}/1000</p>
      ) : null}
    </section>
  )
}

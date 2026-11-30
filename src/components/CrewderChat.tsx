import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, MessagesSquare, Send } from 'lucide-react'
import clsx from 'clsx'
import { Avatar } from './Avatar'
import { Button } from './ui'
import { api, getAccessToken } from '../lib/api'
import { useApp } from '../lib/store'
import type { CrewderMessage } from '../lib/types'

function mergeMessage(
  current: CrewderMessage[],
  incoming: CrewderMessage,
): CrewderMessage[] {
  const index = current.findIndex((message) => message.id === incoming.id)
  if (index === -1) return [...current, incoming]
  const next = current.slice()
  next[index] = incoming
  return next
}

function messageTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

/** CREWDER chat is deliberately separate: its messages never reach achievements. */
export function CrewderChat({ crewderId }: { crewderId: string }) {
  const { me, notify, syncCrewderUnread } = useApp()
  const [messages, setMessages] = useState<CrewderMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [connected, setConnected] = useState(false)
  const socketRef = useRef<WebSocket | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let alive = true
    api
      .crewderMessages(crewderId)
      .then((history) => {
        if (!alive) return
        setMessages(history)
        setLoading(false)
        void syncCrewderUnread()
      })
      .catch((error: unknown) => {
        if (!alive) return
        setLoading(false)
        notify(
          error instanceof Error ? error.message : 'Could not load the CREWDER chat',
          'error',
        )
      })
    return () => {
      alive = false
    }
  }, [crewderId, notify, syncCrewderUnread])

  useEffect(() => {
    const token = getAccessToken()
    if (!token) return
    const accessToken: string = token
    let stopped = false
    let retry: number | null = null

    function connect() {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const socket = new WebSocket(
        `${protocol}//${window.location.host}/ws/crewder/${crewderId}/?token=${encodeURIComponent(accessToken)}`,
      )
      socketRef.current = socket
      socket.onopen = () => setConnected(true)
      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as {
            type?: string
            message?: CrewderMessage | string
          }
          if (data.type === 'message' && data.message && typeof data.message !== 'string') {
            setMessages((current) => mergeMessage(current, data.message as CrewderMessage))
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
        if (stopped || [4401, 4403].includes(event.code)) return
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
        socket.addEventListener('open', () => socket.close(1000, 'Leaving chat'), { once: true })
      } else if (socket.readyState === WebSocket.OPEN) {
        socket.close(1000, 'Leaving chat')
      }
    }
  }, [crewderId, notify])

  useEffect(() => {
    const node = listRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages, loading])

  const send = useCallback(async () => {
    const body = draft.trim()
    if (!body || sending) return
    const socket = socketRef.current
    setDraft('')
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ body }))
      return
    }
    setSending(true)
    try {
      const message = await api.sendCrewderMessage(crewderId, body)
      setMessages((current) => mergeMessage(current, message))
    } catch (error) {
      setDraft(body)
      notify(error instanceof Error ? error.message : 'Could not send the message', 'error')
    } finally {
      setSending(false)
    }
  }, [draft, sending, crewderId, notify])

  return (
    <section className="card mt-4 overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line p-4 pb-3">
        <div>
          <h2 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
            <MessagesSquare className="h-3.5 w-3.5 text-brand" />
            CREWDER chat
          </h2>
          <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
            Just for this crew. Messages here do not count towards achievements.
          </p>
        </div>
        <span
          className={clsx(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider',
            connected
              ? 'border-success/30 bg-success/10 text-success'
              : 'border-line bg-badge text-muted',
          )}
        >
          <span className={clsx('h-1.5 w-1.5 rounded-full', connected ? 'bg-success' : 'bg-disabled')} />
          {connected ? 'live' : 'offline'}
        </span>
      </div>

      <div ref={listRef} className="max-h-[420px] space-y-3 overflow-y-auto p-4">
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
            Say hello to your crew. Only members can read these messages.
          </p>
        ) : (
          messages.map((message) => {
            const mine = message.authorId === me?.id
            return (
              <div key={message.id} className={clsx('flex items-start gap-2.5', mine && 'flex-row-reverse')}>
                <Avatar user={message.author} size="sm" />
                <div className={clsx('min-w-0 max-w-[80%]', mine && 'text-right')}>
                  <div className={clsx('flex flex-wrap items-center gap-1.5 text-[10.5px]', mine && 'justify-end')}>
                    <span className="font-semibold text-ink">{mine ? 'You' : message.author.displayName}</span>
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
          placeholder="Message your CREWDER…"
          aria-label="Message the CREWDER"
          className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-input px-3.5 text-[13px] text-ink outline-none transition placeholder:text-disabled focus:border-brand focus:bg-card focus:ring-4 focus:ring-brand/10"
        />
        <Button type="submit" disabled={!draft.trim() || sending} aria-label="Send message">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span className="hidden sm:inline">Send</span>
        </Button>
      </form>
    </section>
  )
}

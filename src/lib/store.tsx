import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { SESSION_EXPIRED_EVENT, SESSION_STORAGE_KEYS, api, getAccessToken, hasSession } from './api'
import { DEMO_CENTER } from './geo'
import type {
  CreatePlanInput,
  DirectConversation,
  DirectMessage,
  PlanDetail,
  PlanOutcome,
  Point,
  RegisterInput,
  UpdateProfileInput,
  User,
} from './types'

type Status = 'loading' | 'guest' | 'ready'
type ToastTone = 'ok' | 'error'

export type Theme = 'light' | 'dark' | 'friender'
const THEME_KEY = 'friender.theme'

function readTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(THEME_KEY)
    if (saved === 'dark' || saved === 'friender') return saved
  } catch {
    // Private browsing can block storage; fall back to the light palette.
  }
  return 'light'
}

export interface Toast {
  id: number
  message: string
  tone: ToastTone
}

export interface AuthResult {
  ok: boolean
  /** Formal, user-facing message when `ok` is false. */
  error: string | null
}

interface AppContextValue {
  status: Status
  me: User | null
  center: Point
  toast: Toast | null
  /** Bumped after any plan mutation so pages can refetch their lists. */
  plansVersion: number
  /** Bumped when a private message arrives, so Messages can refresh. */
  inboxVersion: number
  theme: Theme
  setTheme: (theme: Theme) => void
  /** Unread private messages across every thread, for the nav badge. */
  unreadTotal: number
  /** Unread CREWDER invites + crew chat messages. */
  crewderUnreadTotal: number
  syncCrewderUnread: () => Promise<void>
  setConversationUnread: (conversationId: string, count: number) => void
  clearConversationUnread: (conversationId: string) => void
  syncUnread: (conversations: DirectConversation[]) => void
  refreshInbox: () => void
  notify: (message: string, tone?: ToastTone) => void
  login: (identifier: string, password: string) => Promise<AuthResult>
  register: (input: RegisterInput) => Promise<AuthResult>
  logout: () => Promise<void>
  updateProfile: (patch: UpdateProfileInput) => Promise<boolean>
  uploadAvatar: (file: File) => Promise<boolean>
  removeAvatar: () => Promise<boolean>
  createPlan: (input: CreatePlanInput) => Promise<PlanDetail | null>
  joinPlan: (planId: string) => Promise<boolean>
  leavePlan: (planId: string, wasRequest?: boolean) => Promise<boolean>
  decideJoinRequest: (
    planId: string,
    userId: string,
    action: 'approve' | 'decline',
  ) => Promise<boolean>
  cancelPlan: (planId: string) => Promise<boolean>
  confirmPlanOutcome: (planId: string, outcome: PlanOutcome) => Promise<boolean>
}

const AppContext = createContext<AppContextValue | null>(null)

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [me, setMe] = useState<User | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [plansVersion, setPlansVersion] = useState(0)
  const [inboxVersion, setInboxVersion] = useState(0)
  const [theme, setTheme] = useState<Theme>(readTheme)
  const [unread, setUnread] = useState<Record<string, number>>({})
  const [crewderUnread, setCrewderUnread] = useState(0)
  const toastId = useRef(0)
  const meIdRef = useRef<string | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      window.localStorage.setItem(THEME_KEY, theme)
    } catch {
      // Storage is optional; the theme still applies for this visit.
    }
  }, [theme])

  useEffect(() => {
    meIdRef.current = me?.id ?? null
  }, [me])

  const meId = me?.id

  const notify = useCallback((message: string, tone: ToastTone = 'ok') => {
    toastId.current += 1
    setToast({ id: toastId.current, message, tone })
  }, [])

  const bumpPlans = useCallback(() => setPlansVersion((value) => value + 1), [])

  const refreshInbox = useCallback(() => {
    setInboxVersion((value) => value + 1)
  }, [])

  const setConversationUnread = useCallback((conversationId: string, count: number) => {
    setUnread((current) => {
      if ((current[conversationId] ?? 0) === count) return current
      return { ...current, [conversationId]: count }
    })
  }, [])

  const clearConversationUnread = useCallback((conversationId: string) => {
    setUnread((current) => {
      if (!current[conversationId]) return current
      const next = { ...current }
      delete next[conversationId]
      return next
    })
  }, [])

  const syncUnread = useCallback((conversations: DirectConversation[]) => {
    const next: Record<string, number> = {}
    for (const conversation of conversations) {
      if (conversation.unreadCount > 0) next[conversation.id] = conversation.unreadCount
    }
    setUnread(next)
  }, [])

  const syncCrewderUnread = useCallback(async () => {
    try {
      const data = await api.crewderNotifications()
      setCrewderUnread(data.total)
    } catch {
      // Badge refresh is best-effort.
    }
  }, [])

  const unreadTotal = useMemo(
    () => Object.values(unread).reduce((sum, count) => sum + count, 0),
    [unread],
  )

  useEffect(() => {
    let alive = true
    api
      .restoreSession()
      .then((user) => {
        if (!alive) return
        setMe(user)
        setStatus(user ? 'ready' : 'guest')
      })
      .catch(() => {
        if (!alive) return
        setMe(null)
        setStatus('guest')
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3600)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    function handleExpired() {
      setMe(null)
      setStatus('guest')
      bumpPlans()
      notify('Your session expired. Sign in to continue.', 'error')
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired)
  }, [bumpPlans, notify])

  /**
   * Tokens live in localStorage, which every tab of the same browser shares.
   * When another tab signs in or out, adopt the account that now owns those
   * tokens. Otherwise a tab could keep showing account B while sending account
   * A's requests, making A's hosted plans look like B's.
   */
  useEffect(() => {
    let syncTimer: number | null = null

    function syncFromStorage() {
      if (syncTimer !== null) window.clearTimeout(syncTimer)
      syncTimer = window.setTimeout(() => {
        syncTimer = null
        const previousId = meIdRef.current
        api
          .restoreSession()
          .then((user) => {
            if (!user && hasSession()) {
              // The tokens are still there, so this was a network hiccup.
              // Keep the current screen instead of faking a sign-out.
              return
            }
            setMe(user)
            setStatus(user ? 'ready' : 'guest')
            bumpPlans()
            if (user && previousId && user.id !== previousId) {
              notify(`Signed in as ${user.displayName} in another tab`)
            } else if (!user && previousId) {
              notify('Signed out in another tab', 'error')
            }
          })
          .catch(() => {
            setMe(null)
            setStatus('guest')
            bumpPlans()
          })
      }, 80)
    }

    function handleStorage(event: StorageEvent) {
      if (event.key === null || SESSION_STORAGE_KEYS.includes(event.key)) {
        syncFromStorage()
      }
    }

    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener('storage', handleStorage)
      if (syncTimer !== null) window.clearTimeout(syncTimer)
    }
  }, [bumpPlans, notify])

  // Keep the nav badge in step with the server whenever the account changes.
  useEffect(() => {
    if (!meId) {
      setUnread({})
      setCrewderUnread(0)
      return
    }
    let alive = true
    api
      .conversations()
      .then((rows) => {
        if (alive) syncUnread(rows)
      })
      .catch(() => {
        // A failed badge refresh is not worth interrupting anyone over.
      })
    void syncCrewderUnread()
    return () => {
      alive = false
    }
  }, [meId, syncUnread, syncCrewderUnread])

  // One inbox socket per session: every private message lands here, whichever
  // thread it belongs to, so the Messages badge stays live on every page.
  useEffect(() => {
    if (!meId) return
    const token = getAccessToken()
    if (!token) return
    const accessToken: string = token
    const myId = meId

    let stopped = false
    let retry: number | null = null
    let socket: WebSocket | null = null

    function connect() {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      socket = new WebSocket(
        `${protocol}//${window.location.host}/ws/inbox/?token=${encodeURIComponent(accessToken)}`,
      )

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as {
            type?: string
            message?: DirectMessage
            payload?: { kind?: string; authorId?: string }
          }
          if (
            data.type === 'dm.message' &&
            data.message &&
            data.message.authorId !== myId
          ) {
            const conversationId = data.message.conversationId
            setUnread((current) => ({
              ...current,
              [conversationId]: (current[conversationId] ?? 0) + 1,
            }))
            setInboxVersion((value) => value + 1)
          } else if (data.type === 'crewder.notification' && data.payload) {
            setCrewderUnread((value) => value + 1)
            setInboxVersion((value) => value + 1)
          }
        } catch {
          // Ignore frames we cannot parse.
        }
      }

      socket.onclose = (event) => {
        socket = null
        if (stopped || [4401, 4403].includes(event.code)) return
        retry = window.setTimeout(connect, 3000)
      }
    }

    connect()

    return () => {
      stopped = true
      if (retry !== null) window.clearTimeout(retry)
      const current = socket
      socket = null
      if (!current) return
      if (current.readyState === WebSocket.CONNECTING) {
        current.addEventListener('open', () => current.close(1000, 'Signing out'), {
          once: true,
        })
      } else if (current.readyState === WebSocket.OPEN) {
        current.close(1000, 'Signing out')
      }
    }
  }, [meId])

  const login = useCallback(
    async (identifier: string, password: string): Promise<AuthResult> => {
      try {
        const user = await api.login(identifier, password)
        setMe(user)
        setStatus('ready')
        bumpPlans()
        notify(`Welcome back, ${user.displayName.split(' ')[0]} 👋`)
        return { ok: true, error: null }
      } catch (error) {
        return {
          ok: false,
          error: messageOf(error, 'We could not sign you in. Please try again.'),
        }
      }
    },
    [bumpPlans, notify],
  )

  const register = useCallback(
    async (input: RegisterInput): Promise<AuthResult> => {
      try {
        const user = await api.register(input)
        setMe(user)
        setStatus('ready')
        bumpPlans()
        notify(`Welcome to Friender, ${user.displayName.split(' ')[0]} 👋`)
        return { ok: true, error: null }
      } catch (error) {
        return {
          ok: false,
          error: messageOf(error, 'We could not create your account. Please try again.'),
        }
      }
    },
    [bumpPlans, notify],
  )

  const logout = useCallback(async () => {
    await api.logout()
    setMe(null)
    setStatus('guest')
    bumpPlans()
    notify('Signed out')
  }, [bumpPlans, notify])

  const updateProfile = useCallback(
    async (patch: UpdateProfileInput) => {
      try {
        setMe(await api.updateMe(patch))
        bumpPlans()
        return true
      } catch (error) {
        notify(messageOf(error, 'Could not update your profile'), 'error')
        return false
      }
    },
    [bumpPlans, notify],
  )

  const uploadAvatar = useCallback(
    async (file: File) => {
      try {
        setMe(await api.uploadAvatar(file))
        notify('Profile photo updated')
        return true
      } catch (error) {
        notify(messageOf(error, 'Could not upload your photo'), 'error')
        return false
      }
    },
    [notify],
  )

  const removeAvatar = useCallback(async () => {
    try {
      setMe(await api.removeAvatar())
      notify('Default profile photo restored')
      return true
    } catch (error) {
      notify(messageOf(error, 'Could not remove your photo'), 'error')
      return false
    }
  }, [notify])

  const createPlan = useCallback(
    async (input: CreatePlanInput) => {
      try {
        const plan = await api.createPlan(input)
        bumpPlans()
        notify('Plan posted — nearby people can see it now')
        return plan
      } catch (error) {
        notify(messageOf(error, 'Could not post the plan'), 'error')
        return null
      }
    },
    [bumpPlans, notify],
  )

  const joinPlan = useCallback(
    async (planId: string) => {
      try {
        const result = await api.joinPlan(planId)
        bumpPlans()
        if (result.requestPending) {
          notify('Join request sent — the host will review it')
        } else {
          notify("You're in — see you there 🎉")
        }
        return true
      } catch (error) {
        notify(messageOf(error, 'Could not join'), 'error')
        return false
      }
    },
    [bumpPlans, notify],
  )

  const leavePlan = useCallback(
    async (planId: string, wasRequest = false) => {
      try {
        await api.leavePlan(planId)
        bumpPlans()
        notify(wasRequest ? 'Join request cancelled' : 'You left the plan')
        return true
      } catch (error) {
        notify(messageOf(error, 'Could not leave'), 'error')
        return false
      }
    },
    [bumpPlans, notify],
  )

  const decideJoinRequest = useCallback(
    async (planId: string, userId: string, action: 'approve' | 'decline') => {
      try {
        await api.decideJoinRequest(planId, userId, action)
        bumpPlans()
        notify(action === 'approve' ? 'Person accepted into the plan' : 'Join request declined')
        return true
      } catch (error) {
        notify(messageOf(error, 'Could not update the join request'), 'error')
        return false
      }
    },
    [bumpPlans, notify],
  )

  const cancelPlan = useCallback(
    async (planId: string) => {
      try {
        await api.cancelPlan(planId)
        bumpPlans()
        notify('Plan cancelled')
        return true
      } catch (error) {
        notify(messageOf(error, 'Could not cancel'), 'error')
        return false
      }
    },
    [bumpPlans, notify],
  )

  const confirmPlanOutcome = useCallback(
    async (planId: string, outcome: PlanOutcome) => {
      try {
        await api.setPlanOutcome(planId, outcome)
        bumpPlans()
        notify(
          outcome === 'completed'
            ? 'Event marked as completed — everyone who joined gets credit 🎉'
            : outcome === 'cancelled'
              ? 'Event marked as cancelled'
              : 'We will ask again in 24 hours',
        )
        return true
      } catch (error) {
        notify(messageOf(error, 'Could not update the event'), 'error')
        return false
      }
    },
    [bumpPlans, notify],
  )

  const center = useMemo<Point>(
    () =>
      me && me.lat !== null && me.lng !== null
        ? { lat: me.lat, lng: me.lng }
        : DEMO_CENTER,
    [me],
  )

  const value = useMemo<AppContextValue>(
    () => ({
      status,
      me,
      center,
      toast,
      plansVersion,
      inboxVersion,
      theme,
      setTheme,
      unreadTotal,
      crewderUnreadTotal: crewderUnread,
      syncCrewderUnread,
      setConversationUnread,
      clearConversationUnread,
      syncUnread,
      refreshInbox,
      notify,
      login,
      register,
      logout,
      updateProfile,
      uploadAvatar,
      removeAvatar,
      createPlan,
      joinPlan,
      leavePlan,
      decideJoinRequest,
      cancelPlan,
      confirmPlanOutcome,
    }),
    [
      status,
      me,
      center,
      toast,
      plansVersion,
      inboxVersion,
      theme,
      setTheme,
      unreadTotal,
      crewderUnread,
      syncCrewderUnread,
      setConversationUnread,
      clearConversationUnread,
      syncUnread,
      refreshInbox,
      notify,
      login,
      register,
      logout,
      updateProfile,
      uploadAvatar,
      removeAvatar,
      createPlan,
      joinPlan,
      leavePlan,
      decideJoinRequest,
      cancelPlan,
      confirmPlanOutcome,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>')
  return ctx
}

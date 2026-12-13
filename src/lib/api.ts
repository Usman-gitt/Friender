import type {
  AchievementsResponse,
  CityOption,
  CreatePlanInput,
  Crewder,
  CrewderBadgeId,
  CrewderDetail,
  CrewderInvite,
  CrewderMessage,
  CrewderNotifications,
  CrewderSuggestion,
  CrewderVisibility,
  DirectConversation,
  DirectMessage,
  FriendRequestsResponse,
  FriendSummary,
  JoinPlanResult,
  Plan,
  PlanDetail,
  PlanMessage,
  PlanOutcome,
  PlanPhoto,
  PeopleMetPerson,
  PublicUser,
  RegisterInput,
  UpdateProfileInput,
  User,
} from './types'

/**
 * Browser client for the Django REST API. The Vite dev server proxies `/api`
 * to the backend, so everything is same-origin and no CORS setup is needed.
 */

const API_BASE = '/api'
const ACCESS_KEY = 'friender.access'
const REFRESH_KEY = 'friender.refresh'

/** Token keys that the app keeps in localStorage, shared by every tab. */
export const SESSION_STORAGE_KEYS = [ACCESS_KEY, REFRESH_KEY]

export const SESSION_EXPIRED_EVENT = 'friender:session-expired'

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(message: string, status: number, code = 'request_failed') {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

interface AuthResponse {
  user: User
  access: string
  refresh: string
}

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function getAccessToken(): string | null {
  return storage()?.getItem(ACCESS_KEY) ?? null
}

export function getRefreshToken(): string | null {
  return storage()?.getItem(REFRESH_KEY) ?? null
}

export function hasSession(): boolean {
  return Boolean(getRefreshToken())
}

function saveTokens(access: string, refresh?: string): void {
  const store = storage()
  if (!store) return
  store.setItem(ACCESS_KEY, access)
  if (refresh) store.setItem(REFRESH_KEY, refresh)
}

export function clearTokens(): void {
  const store = storage()
  if (!store) return
  store.removeItem(ACCESS_KEY)
  store.removeItem(REFRESH_KEY)
}

function expireSession(): void {
  clearTokens()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  }
}

async function parseError(response: Response): Promise<ApiError> {
  let message = response.statusText || 'Request failed'
  let code = 'request_failed'

  try {
    const body = await response.json()
    if (body?.error?.message) message = body.error.message
    if (body?.error?.code) code = body.error.code
    else if (typeof body?.detail === 'string') message = body.detail
  } catch {
    // The body was empty or not JSON — keep the status text.
  }

  return new ApiError(message, response.status, code)
}

/** One in-flight refresh shared by every caller waiting on an expired token. */
let refreshPromise: Promise<string | null> | null = null

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise

  const refresh = getRefreshToken()
  if (!refresh) return null

  const promise = (async () => {
    try {
      const response = await fetch(`${API_BASE}/auth/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      })

      if (!response.ok) {
        expireSession()
        return null
      }

      const data = (await response.json()) as { access: string; refresh?: string }
      saveTokens(data.access, data.refresh)
      return data.access
    } catch {
      expireSession()
      return null
    }
  })()

  refreshPromise = promise
  void promise.finally(() => {
    if (refreshPromise === promise) refreshPromise = null
  })

  return promise
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Skip the Authorization header (login, register, refresh). */
  anonymous?: boolean
  /** Internal: prevents an endless refresh → 401 → refresh loop. */
  retried?: boolean
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, anonymous = false, retried = false } = options

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
  }

  if (!anonymous) {
    const access = getAccessToken()
    if (access) headers.Authorization = `Bearer ${access}`
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(
      'Cannot reach the Friender API. Is the backend running?',
      0,
      'network_error',
    )
  }

  if (response.status === 401 && !anonymous && !retried) {
    const access = await refreshAccessToken()
    if (!access) {
      throw new ApiError('Your session has expired. Please sign in again.', 401, 'session_expired')
    }
    return request<T>(path, { ...options, retried: true })
  }

  if (!response.ok) throw await parseError(response)
  if (response.status === 204) return undefined as T

  return (await response.json()) as T
}

export const api = {
  // ------------------------------------------------------------- auth ---

  async register(input: RegisterInput): Promise<User> {
    const data = await request<AuthResponse>('/auth/register/', {
      method: 'POST',
      body: input,
      anonymous: true,
    })
    saveTokens(data.access, data.refresh)
    return data.user
  },

  async login(identifier: string, password: string): Promise<User> {
    const data = await request<AuthResponse>('/auth/login/', {
      method: 'POST',
      body: { identifier, password },
      anonymous: true,
    })
    saveTokens(data.access, data.refresh)
    return data.user
  },

  async logout(): Promise<void> {
    const refresh = getRefreshToken()
    try {
      if (refresh) {
        await request<void>('/auth/logout/', {
          method: 'POST',
          body: { refresh },
        })
      }
    } catch {
      // If the access token had expired, the request wrapper refreshed and
      // rotated the refresh token. Retry with the current one so it is
      // blacklisted too.
      const current = getRefreshToken()
      if (current && current !== refresh) {
        try {
          await request<void>('/auth/logout/', {
            method: 'POST',
            body: { refresh: current },
          })
        } catch {
          // The local session is cleared either way.
        }
      }
    } finally {
      clearTokens()
    }
  },

  /** Restore the saved session on boot, if the refresh token is still valid. */
  async restoreSession(): Promise<User | null> {
    if (!hasSession()) return null
    try {
      return await this.me()
    } catch (error) {
      // Keep the tokens when the backend is simply unreachable; the user can
      // retry without signing in again.
      if (!(error instanceof ApiError && error.status === 0)) clearTokens()
      return null
    }
  },

  // ---------------------------------------------------------- profile ---

  me(): Promise<User> {
    return request<User>('/me/')
  },

  updateMe(patch: UpdateProfileInput): Promise<User> {
    return request<User>('/me/', { method: 'PATCH', body: patch })
  },

  uploadAvatar(file: File): Promise<User> {
    const form = new FormData()
    form.append('avatar', file)
    return request<User>('/me/avatar/', { method: 'POST', body: form })
  },

  removeAvatar(): Promise<User> {
    return request<User>('/me/avatar/', { method: 'DELETE' })
  },

  achievements(): Promise<AchievementsResponse> {
    return request<AchievementsResponse>('/me/achievements/')
  },

  publicUser(id: string): Promise<PublicUser> {
    return request<PublicUser>(`/users/${id}/`)
  },

  toggleLike(id: string): Promise<{ liked: boolean; likes: number }> {
    return request<{ liked: boolean; likes: number }>(`/users/${id}/like/`, {
      method: 'POST',
    })
  },

  async peopleMet(): Promise<PeopleMetPerson[]> {
    const data = await request<{ people: PeopleMetPerson[] }>('/me/people/')
    return data.people
  },

  // ---------------------------------------------------------- friends ---

  async friends(): Promise<FriendSummary[]> {
    const data = await request<{ friends: FriendSummary[] }>('/me/friends/')
    return data.friends
  },

  friendRequests(): Promise<FriendRequestsResponse> {
    return request<FriendRequestsResponse>('/me/friend-requests/')
  },

  requestFriend(userId: string): Promise<{ state: string; requestId: string }> {
    return request(`/users/${userId}/friend-request/`, { method: 'POST' })
  },

  removeFriend(userId: string): Promise<void> {
    return request<void>(`/users/${userId}/friend-request/`, { method: 'DELETE' })
  },

  decideFriendRequest(
    requestId: string,
    action: 'accept' | 'decline',
  ): Promise<{ decision: 'accepted' | 'declined'; requestId: string }> {
    return request(`/friend-requests/${requestId}/`, {
      method: 'POST',
      body: { action },
    })
  },

  // ------------------------------------------------------------ plans ---

  async nearbyPlans(params: {
    lat: number
    lng: number
    radius: number
    /** Browse a specific city instead of the radius; distances stay viewer-relative. */
    city?: string
    country?: string
  }): Promise<Plan[]> {
    const query = new URLSearchParams({
      lat: String(params.lat),
      lng: String(params.lng),
      radius: String(params.radius),
    })
    if (params.city) query.set('city', params.city)
    if (params.country) query.set('country', params.country)
    const data = await request<{ plans: Plan[] }>(`/plans/nearby/?${query}`)
    return data.plans
  },

  async planCities(): Promise<CityOption[]> {
    const data = await request<{ cities: CityOption[] }>('/plans/cities/')
    return data.cities
  },

  async myPlans(role: 'going' | 'hosting' | 'requested'): Promise<Plan[]> {
    const data = await request<{ plans: Plan[] }>(`/me/plans/?role=${role}`)
    return data.plans
  },

  async planPrompt(): Promise<Plan | null> {
    const data = await request<{ plan: Plan | null }>('/me/plans/prompt/')
    return data.plan
  },

  setPlanOutcome(
    id: string,
    outcome: PlanOutcome,
  ): Promise<{ id: string; status: string; needsOutcome: boolean }> {
    return request(`/plans/${id}/outcome/`, {
      method: 'POST',
      body: { outcome },
    })
  },

  plan(id: string): Promise<PlanDetail> {
    return request<PlanDetail>(`/plans/${id}/`)
  },

  createPlan(input: CreatePlanInput): Promise<PlanDetail> {
    return request<PlanDetail>('/plans/', { method: 'POST', body: input })
  },

  async uploadPlanPhoto(
    planId: string,
    file: File,
  ): Promise<PlanPhoto> {
    const form = new FormData()
    form.append('photo', file)
    const data = await request<{ photo: PlanPhoto }>(`/plans/${planId}/photos/`, {
      method: 'POST',
      body: form,
    })
    return data.photo
  },

  deletePlanPhoto(planId: string, photoId: string): Promise<void> {
    return request<void>(`/plans/${planId}/photos/${photoId}/`, {
      method: 'DELETE',
    })
  },

  joinPlan(id: string): Promise<JoinPlanResult> {
    return request<JoinPlanResult>(`/plans/${id}/join/`, { method: 'POST' })
  },

  leavePlan(id: string): Promise<void> {
    return request<void>(`/plans/${id}/join/`, { method: 'DELETE' })
  },

  decideJoinRequest(
    id: string,
    userId: string,
    action: 'approve' | 'decline',
  ): Promise<{ decision: 'approved' | 'declined'; pendingCount: number }> {
    return request(`/plans/${id}/requests/${userId}/`, {
      method: 'POST',
      body: { action },
    })
  },

  cancelPlan(id: string): Promise<void> {
    return request<void>(`/plans/${id}/`, { method: 'DELETE' })
  },

  // ------------------------------------------------------------- chat ---

  async messages(planId: string): Promise<PlanMessage[]> {
    const data = await request<{ messages: PlanMessage[] }>(
      `/plans/${planId}/messages/`,
    )
    return data.messages
  },

  sendMessage(planId: string, body: string): Promise<PlanMessage> {
    return request<PlanMessage>(`/plans/${planId}/messages/`, {
      method: 'POST',
      body: { body },
    })
  },

  // -------------------------------------------------------- messages ---

  async conversations(): Promise<DirectConversation[]> {
    const data = await request<{ conversations: DirectConversation[] }>(
      '/me/conversations/',
    )
    return data.conversations
  },

  async startConversation(
    userId: string,
  ): Promise<DirectConversation> {
    const data = await request<{ conversation: DirectConversation }>(
      '/me/conversations/',
      { method: 'POST', body: { userId } },
    )
    return data.conversation
  },

  async directMessages(conversationId: string): Promise<DirectMessage[]> {
    const data = await request<{ messages: DirectMessage[] }>(
      `/conversations/${conversationId}/messages/`,
    )
    return data.messages
  },

  sendDirectMessage(
    conversationId: string,
    input: { body?: string; planId?: string; crewderId?: string },
  ): Promise<DirectMessage> {
    return request<DirectMessage>(`/conversations/${conversationId}/messages/`, {
      method: 'POST',
      body: input,
    })
  },

  markConversationRead(conversationId: string): Promise<{ unreadCount: number }> {
    return request(`/conversations/${conversationId}/read/`, { method: 'POST' })
  },

  // ---------------------------------------------------------- crewder ---

  async crewders(params?: {
    visibility?: 'all' | CrewderVisibility
    scope?: 'all' | 'mine' | 'invites'
  }): Promise<Crewder[]> {
    const query = new URLSearchParams()
    if (params?.visibility && params.visibility !== 'all') query.set('visibility', params.visibility)
    if (params?.scope && params.scope !== 'all') query.set('scope', params.scope)
    const suffix = query.toString()
    const data = await request<{ crewders: Crewder[] }>(`/crewders/${suffix ? `?${suffix}` : ''}`)
    return data.crewders
  },

  crewder(id: string): Promise<CrewderDetail> {
    return request<CrewderDetail>(`/crewders/${id}/`)
  },

  createCrewder(input: {
    name: string
    description?: string
    maxMembers: number
    visibility: CrewderVisibility
    badge?: CrewderBadgeId | ''
  }): Promise<CrewderDetail> {
    return request<CrewderDetail>('/crewders/', { method: 'POST', body: input })
  },

  updateCrewder(
    id: string,
    patch: Partial<{
      name: string
      description: string
      maxMembers: number
      visibility: CrewderVisibility
      badge: CrewderBadgeId | ''
    }>,
  ): Promise<CrewderDetail> {
    return request<CrewderDetail>(`/crewders/${id}/`, { method: 'PATCH', body: patch })
  },

  deleteCrewder(id: string): Promise<void> {
    return request<void>(`/crewders/${id}/`, { method: 'DELETE' })
  },

  joinCrewder(id: string): Promise<CrewderDetail> {
    return request<CrewderDetail>(`/crewders/${id}/join/`, { method: 'POST' })
  },

  leaveCrewder(id: string): Promise<void> {
    return request<void>(`/crewders/${id}/join/`, { method: 'DELETE' })
  },

  inviteToCrewder(id: string, userId: string): Promise<CrewderInvite> {
    return request<CrewderInvite>(`/crewders/${id}/invite/`, {
      method: 'POST',
      body: { userId },
    })
  },

  decideCrewderInvite(
    crewderId: string,
    inviteId: string,
    action: 'accept' | 'decline',
  ): Promise<CrewderDetail> {
    return request<CrewderDetail>(`/crewders/${crewderId}/invites/${inviteId}/`, {
      method: 'POST',
      body: { action },
    })
  },

  cancelCrewderInvite(crewderId: string, inviteId: string): Promise<void> {
    return request<void>(`/crewders/${crewderId}/invites/${inviteId}/`, {
      method: 'DELETE',
    })
  },

  kickFromCrewder(crewderId: string, userId: string): Promise<void> {
    return request<void>(`/crewders/${crewderId}/members/${userId}/`, {
      method: 'DELETE',
    })
  },

  async crewderInvites(): Promise<CrewderInvite[]> {
    const data = await request<{ invites: CrewderInvite[] }>('/me/crewder-invites/')
    return data.invites
  },

  crewderNotifications(): Promise<CrewderNotifications> {
    return request<CrewderNotifications>('/me/crewder-notifications/')
  },

  async crewderMessages(crewderId: string): Promise<CrewderMessage[]> {
    const data = await request<{ messages: CrewderMessage[] }>(
      `/crewders/${crewderId}/messages/`,
    )
    return data.messages
  },

  sendCrewderMessage(crewderId: string, body: string): Promise<CrewderMessage> {
    return request<CrewderMessage>(`/crewders/${crewderId}/messages/`, {
      method: 'POST',
      body: { body },
    })
  },

  async crewderSuggestions(): Promise<CrewderSuggestion[]> {
    const data = await request<{ suggestions: CrewderSuggestion[] }>(
      '/crewder-suggestions/',
    )
    return data.suggestions
  },

  dismissCrewderSuggestion(planId: string): Promise<void> {
    return request<void>(`/crewder-suggestions/${planId}/dismiss/`, {
      method: 'POST',
    })
  },
}

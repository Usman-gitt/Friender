export type CategoryId =
  | 'hiking'
  | 'run'
  | 'sports'
  | 'coffee'
  | 'food'
  | 'gaming'
  | 'music'
  | 'study'
  | 'arts'
  | 'language'
  | 'boardgames'
  | 'walk'
  | 'cycling'
  | 'other'

export interface Category {
  id: CategoryId
  label: string
  emoji: string
  /** tailwind gradient utilities for the icon tile */
  tile: string
  /** tailwind text colour used for small accents */
  text: string
  /** hex colour, used for map pins / accents */
  hex: string
}

export interface Point {
  lat: number
  lng: number
}

/** The compact user shape returned inside plans and chat messages. */
export interface UserSummary {
  id: string
  handle: string
  displayName: string
  /** Uploaded profile photo, or null to show the default silhouette. */
  avatarUrl: string | null
  /** Retained for older API payloads; the UI no longer offers these choices. */
  avatarEmoji: string
  /** tailwind gradient utilities built from the Friender palette */
  avatarColor: string
}

/** The authenticated user returned by /api/me/ and the auth endpoints. */
export interface User extends UserSummary {
  email: string
  bio: string
  birthDate: string | null
  radiusM: number
  locationLabel: string
  /** null only for accounts created outside the registration form */
  lat: number | null
  lng: number | null
  interests: CategoryId[]
  createdAt: string
}

/** Another member's public profile, returned by /api/users/{id}/. */
export interface PublicUser extends UserSummary {
  bio: string
  locationLabel: string
  interests: CategoryId[]
  createdAt: string
  likesCount: number
  viewsCount: number
  likedByMe: boolean
  friendsCount: number
  /** Relationship with the signed-in viewer. */
  friendship: FriendshipState
  /** The pending request between you, whichever way it points. */
  friendRequestId: string | null
}

/** How the signed-in viewer is related to another member. */
export type FriendshipState = 'self' | 'none' | 'outgoing' | 'incoming' | 'friends'

export interface FriendSummary extends UserSummary {
  friendsSince: string
}

export interface FriendRequest {
  id: string
  user: UserSummary
  createdAt: string
}

export interface FriendRequestsResponse {
  incoming: FriendRequest[]
  outgoing: FriendRequest[]
}

export interface Achievement {
  id: string
  name: string
  description: string
  target: number
  /** The user's live counter for this category. */
  current: number
  unlocked: boolean
  /** 1 (first milestone) to 5 (final milestone). */
  tier: number
}

export interface AchievementCategory {
  id: 'messages' | 'crewder' | 'hosted' | 'joined' | 'likes' | 'views'
  label: string
  description: string
  current: number
  /** Next milestone still locked, or null when every tier is unlocked. */
  nextTarget: number | null
  unlockedCount: number
  achievements: Achievement[]
}

export interface AchievementsResponse {
  stats: {
    messagesSent: number
    crewderJoined: number
    eventsHosted: number
    eventsJoined: number
    likesReceived: number
    profileViews: number
  }
  categories: AchievementCategory[]
}

/** What a host can say about an event whose meeting time has passed. */
export type PlanOutcome = 'completed' | 'cancelled' | 'ongoing'

/** Someone the member shared a confirmed event with. */
export interface PeopleMetPerson extends UserSummary {
  /** How many confirmed events you were both at. */
  sharedEvents: number
  /** Start time of the most recent shared event. */
  lastSharedAt: string
  likedByMe: boolean
}

export interface PlanMember extends UserSummary {
  role: 'host' | 'member'
  status?: 'pending' | 'joined' | 'waitlisted' | 'declined' | 'left'
  /** Present on host-only join requests. */
  joinedAt?: string
}

export type PlanStatus = 'open' | 'full' | 'cancelled' | 'completed'
export type JoinPolicy = 'open' | 'approval'
export type LocationLevel = 'exact' | 'approximate' | 'city'

/** A photo of the event place, uploaded by the host (max 5). */
export interface PlanPhoto {
  id: string
  url: string
  position: number
}

/** Plan card returned by /api/plans/nearby/ and /api/me/plans/. */
export interface Plan {
  id: string
  hostId: string
  title: string
  description: string
  categoryId: CategoryId
  city: string
  country: string
  /** Exact meeting-point name, only for the host. */
  placeLabel: string
  /** Exact street address, only for the host. */
  address: string
  /** Neighbourhood/area, for the host and accepted members. */
  areaLabel: string
  joinPolicy: JoinPolicy
  locationLevel: LocationLevel
  /** Exact for the host, approximate for accepted members, null otherwise. */
  lat: number | null
  lng: number | null
  distanceM: number
  startsAt: string
  durationMin: number
  maxPeople: number
  memberCount: number
  /** Pending join requests. Only populated for the host. */
  pendingCount: number
  spotsLeft: number
  isFull: boolean
  status: PlanStatus
  isDemo: boolean
  joined: boolean
  hosting: boolean
  requestPending: boolean
  /** The host still has to say whether a started event happened. */
  needsOutcome: boolean
  /** The meeting time has passed and the event is still unresolved. */
  hasStarted: boolean
  host: UserSummary
  membersPreview: UserSummary[]
  /** Photos the host added; empty when none were uploaded. */
  photos: PlanPhoto[]
}

/** Plan detail returned by /api/plans/{id}/ and /api/plans/ (create). */
export interface PlanDetail extends Plan {
  members: PlanMember[]
  joinRequests: PlanMember[]
}

export interface CreatePlanInput {
  title: string
  description: string
  categoryId: CategoryId
  placeLabel: string
  city: string
  country: string
  areaLabel: string
  address: string
  joinPolicy: JoinPolicy
  lat: number
  lng: number
  startsAt: string
  durationMin: number
  maxPeople: number
}

export interface JoinPlanResult {
  spotsLeft: number
  status: PlanStatus
  alreadyMember: boolean
  requestPending: boolean
  joinPolicy: JoinPolicy
  role?: 'host' | 'member'
}


export interface RegisterInput {
  email: string
  password: string
  handle?: string
  displayName: string
  radiusM: number
  lat: number
  lng: number
  locationLabel: string
  interests: CategoryId[]
}

export interface UpdateProfileInput {
  displayName?: string
  bio?: string
  birthDate?: string | null
  radiusM?: number
  lat?: number
  lng?: number
  locationLabel?: string
  interests?: CategoryId[]
}

/** A city that currently has upcoming plans. */
export interface CityOption {
  city: string
  country: string
  count: number
}

/** One message in a plan's group chat. */
export interface PlanMessage {
  id: string
  planId: string
  authorId: string
  author: UserSummary
  body: string
  createdAt: string
}

/** Viewer-safe snapshot of a plan inside a direct-message invite. */
export interface PlanInvite {
  id: string
  title: string
  categoryId: CategoryId
  city: string
  country: string
  startsAt: string
  durationMin: number
  status: PlanStatus
  memberCount: number
  maxPeople: number
  host: UserSummary
}

export type DirectMessageKind = 'text' | 'invite' | 'crewder'

/** One private message between two friends. */
export interface DirectMessage {
  id: string
  conversationId: string
  authorId: string
  author: UserSummary
  body: string
  kind: DirectMessageKind
  /** Present when `kind` is `invite`. */
  plan: PlanInvite | null
  /** Present when `kind` is `crewder`. */
  crewder: CrewderInviteEmbed | null
  createdAt: string
}

/** A private thread with one friend, as listed in Messages. */
export interface DirectConversation {
  id: string
  other: UserSummary
  lastMessage: DirectMessage | null
  lastMessageAt: string
  unreadCount: number
  /** False after unfriending: history stays readable, sending is blocked. */
  canMessage: boolean
}

export type CrewderVisibility = 'open' | 'invite'

export type CrewderBadgeId =
  | 'leaf'
  | 'flame'
  | 'star'
  | 'moon'
  | 'bolt'
  | 'wave'
  | 'peak'
  | 'coffee'
  | 'compass'
  | 'spark'
  | 'shield'
  | 'crown'

export interface CrewderInviteEmbed {
  id: string
  name: string
  badge: CrewderBadgeId | ''
  visibility: CrewderVisibility
  memberCount: number
  maxMembers: number
  owner: UserSummary
}

export interface Crewder {
  id: string
  name: string
  description: string
  maxMembers: number
  visibility: CrewderVisibility
  badge: CrewderBadgeId | ''
  owner: UserSummary
  createdAt: string
  memberCount: number
  isFull: boolean
  isMember: boolean
  canManage: boolean
  canJoin: boolean
  hasInvite: boolean
}

export interface CrewderMember extends UserSummary {
  isOwner: boolean
  joinedAt: string
}

export interface CrewderInvite {
  id: string
  crewderId: string
  crewderName: string
  badge: CrewderBadgeId | ''
  memberCount: number
  inviter: UserSummary
  expiresAt: string | null
  createdAt: string
}

export interface CrewderDetail extends Crewder {
  members: CrewderMember[]
  invites: Array<{
    id: string
    user: UserSummary
    status: 'pending' | 'accepted' | 'declined'
    createdAt: string
  }>
}

export interface CrewderMessage {
  id: string
  crewderId: string
  authorId: string
  author: UserSummary
  body: string
  createdAt: string
}

export interface CrewderSuggestion {
  planId: string
  title: string
  city: string
  startsAt: string
  categoryId: CategoryId
}

export interface CrewderNotifications {
  invites: number
  unreadMessages: number
  total: number
}

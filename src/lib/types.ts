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

export interface PlanMember extends UserSummary {
  role: 'host' | 'member'
}

export type PlanStatus = 'open' | 'full' | 'cancelled' | 'completed'

/** Plan card returned by /api/plans/nearby/ and /api/me/plans/. */
export interface Plan {
  id: string
  hostId: string
  title: string
  description: string
  categoryId: CategoryId
  placeLabel: string
  lat: number
  lng: number
  distanceM: number
  startsAt: string
  durationMin: number
  maxPeople: number
  memberCount: number
  spotsLeft: number
  isFull: boolean
  status: PlanStatus
  isDemo: boolean
  joined: boolean
  hosting: boolean
  host: UserSummary
  membersPreview: UserSummary[]
}

/** Plan detail returned by /api/plans/{id}/ and /api/plans/ (create). */
export interface PlanDetail extends Plan {
  members: PlanMember[]
}

export interface CreatePlanInput {
  title: string
  description: string
  categoryId: CategoryId
  placeLabel: string
  lat: number
  lng: number
  startsAt: string
  durationMin: number
  maxPeople: number
}

export interface RegisterInput {
  email: string
  password: string
  handle?: string
  displayName: string
  avatarEmoji: string
  avatarColor: string
  radiusM: number
  lat: number
  lng: number
  locationLabel: string
  interests: CategoryId[]
}

export interface UpdateProfileInput {
  displayName?: string
  bio?: string
  avatarEmoji?: string
  avatarColor?: string
  birthDate?: string | null
  radiusM?: number
  lat?: number
  lng?: number
  locationLabel?: string
  interests?: CategoryId[]
}

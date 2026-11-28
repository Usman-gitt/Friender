import type { User } from '../lib/types'
import clsx from 'clsx'

const DEFAULT_AVATAR = '/default-avatar.svg'

const SIZES = {
  xs: 'h-6 w-6 text-[11px]',
  sm: 'h-8 w-8 text-sm',
  md: 'h-11 w-11 text-lg',
  lg: 'h-20 w-20 text-3xl',
} as const

/** Anything with a name can be shown; a photo replaces the default silhouette. */
export type AvatarUser = Pick<User, 'displayName'> &
  Partial<Pick<User, 'id' | 'avatarUrl' | 'avatarEmoji' | 'avatarColor'>>

export function Avatar({
  user,
  size = 'sm',
  className,
  ring = false,
}: {
  user: AvatarUser
  size?: keyof typeof SIZES
  className?: string
  ring?: boolean
}) {
  return (
    <span
      title={user.displayName}
      className={clsx(
        'inline-grid shrink-0 select-none place-items-center overflow-hidden rounded-full bg-input shadow-inner',
        SIZES[size],
        ring && 'ring-2 ring-card',
        className,
      )}
    >
      <img
        src={user.avatarUrl || DEFAULT_AVATAR}
        alt={user.displayName}
        draggable={false}
        className="h-full w-full object-cover"
        onError={(event) => {
          const image = event.currentTarget
          if (!image.src.endsWith(DEFAULT_AVATAR)) image.src = DEFAULT_AVATAR
        }}
      />
    </span>
  )
}

export function AvatarStack({
  users,
  max = 4,
  size = 'xs',
  extraLabel,
}: {
  users: AvatarUser[]
  max?: number
  size?: keyof typeof SIZES
  extraLabel?: string
}) {
  const shown = users.slice(0, max)
  const remaining = users.length - shown.length

  return (
    <div className="flex items-center">
      <div className="flex -space-x-2">
        {shown.map((user, index) => (
          <Avatar key={user.id ?? index} user={user} size={size} ring />
        ))}
      </div>
      {remaining > 0 || extraLabel ? (
        <span className="ml-2 text-[11px] font-medium text-muted">
          {extraLabel ?? `+${remaining}`}
        </span>
      ) : null}
    </div>
  )
}

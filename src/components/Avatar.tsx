import type { User } from '../lib/types'
import clsx from 'clsx'

const SIZES = {
  xs: 'h-6 w-6 text-[11px]',
  sm: 'h-8 w-8 text-sm',
  md: 'h-11 w-11 text-lg',
  lg: 'h-20 w-20 text-3xl',
} as const

export function Avatar({
  user,
  size = 'sm',
  className,
  ring = false,
}: {
  user: Pick<User, 'avatarEmoji' | 'avatarColor' | 'displayName'>
  size?: keyof typeof SIZES
  className?: string
  ring?: boolean
}) {
  return (
    <span
      aria-hidden="true"
      title={user.displayName}
      className={clsx(
        'inline-grid shrink-0 select-none place-items-center rounded-full bg-gradient-to-br shadow-inner',
        user.avatarColor,
        SIZES[size],
        ring && 'ring-2 ring-card',
        className,
      )}
    >
      <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">{user.avatarEmoji}</span>
    </span>
  )
}

export function AvatarStack({
  users,
  max = 4,
  size = 'xs',
  extraLabel,
}: {
  users: Array<Pick<User, 'id' | 'displayName' | 'avatarEmoji' | 'avatarColor'>>
  max?: number
  size?: keyof typeof SIZES
  extraLabel?: string
}) {
  const shown = users.slice(0, max)
  const remaining = users.length - shown.length

  return (
    <div className="flex items-center">
      <div className="flex -space-x-2">
        {shown.map((user) => (
          <Avatar key={user.id} user={user} size={size} ring />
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

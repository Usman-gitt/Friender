import clsx from 'clsx'
import { badgeOption, DEFAULT_CREWDER_AVATAR } from '../lib/crewder'
import type { CrewderBadgeId } from '../lib/types'

const SIZES = {
  sm: 'h-9 w-9 text-base rounded-xl',
  md: 'h-12 w-12 text-xl rounded-2xl',
  lg: 'h-20 w-20 text-3xl rounded-3xl',
} as const

/** A CREWDER's picture is its chosen badge; no badge shows a neutral group mark. */
export function CrewderAvatar({
  badge,
  size = 'md',
  className,
}: {
  badge: CrewderBadgeId | ''
  size?: keyof typeof SIZES
  className?: string
}) {
  const option = badgeOption(badge)

  if (!option) {
    return (
      <span
        className={clsx(
          'inline-grid shrink-0 place-items-center overflow-hidden rounded-2xl ring-1 ring-line',
          SIZES[size],
          className,
        )}
      >
        <img
          src={DEFAULT_CREWDER_AVATAR}
          alt=""
          draggable={false}
          className="h-full w-full object-cover"
        />
      </span>
    )
  }

  const Icon = option.icon
  return (
    <span
      title={option.label}
      className={clsx(
        'inline-grid shrink-0 place-items-center bg-gradient-to-br text-white shadow-inner ring-1 ring-line',
        option.tile,
        SIZES[size],
        className,
      )}
    >
      <Icon className="h-[55%] w-[55%]" strokeWidth={2.2} />
    </span>
  )
}

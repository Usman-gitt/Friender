import { useEffect, useState } from 'react'
import {
  CalendarCheck,
  CalendarPlus,
  Eye,
  Heart,
  Lock,
  Medal,
  MessageCircle,
  RefreshCw,
  Trophy,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../lib/api'
import { useApp } from '../lib/store'
import type {
  Achievement,
  AchievementCategory,
  AchievementsResponse,
} from '../lib/types'

const CATEGORY_ICONS: Record<AchievementCategory['id'], LucideIcon> = {
  messages: MessageCircle,
  crewder: UsersRound,
  hosted: CalendarPlus,
  joined: CalendarCheck,
  likes: Heart,
  views: Eye,
}

function formatCount(value: number): string {
  return value.toLocaleString()
}

function AchievementRow({ achievement }: { achievement: Achievement }) {
  const pct = Math.min(
    100,
    Math.round((achievement.current / achievement.target) * 100),
  )

  return (
    <div
      className={clsx(
        'rounded-xl border p-3',
        achievement.unlocked
          ? 'border-brand/30 bg-card'
          : 'border-line bg-card/60',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {achievement.unlocked ? (
            <Medal className="h-3.5 w-3.5 shrink-0 text-brand" />
          ) : (
            <Lock className="h-3.5 w-3.5 shrink-0 text-disabled" />
          )}
          <p
            className={clsx(
              'truncate text-[11.5px] font-bold',
              achievement.unlocked ? 'text-ink' : 'text-muted',
            )}
          >
            {achievement.name}
          </p>
        </div>
        <span
          className={clsx(
            'shrink-0 rounded-full border px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider',
            achievement.unlocked
              ? 'border-success/25 bg-success/10 text-success'
              : 'border-line bg-input text-muted',
          )}
        >
          {achievement.unlocked ? 'Unlocked' : formatCount(achievement.target)}
        </span>
      </div>

      <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
        {achievement.description}
      </p>

      <div className="mt-2 h-1 overflow-hidden rounded-full bg-input">
        <div
          className={clsx(
            'h-full rounded-full',
            achievement.unlocked ? 'bg-brand' : 'bg-disabled',
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1 text-[9.5px] text-disabled">
        {achievement.unlocked
          ? 'Milestone complete'
          : `${formatCount(achievement.current)} / ${formatCount(achievement.target)}`}
      </p>
    </div>
  )
}

function CategoryBlock({ category }: { category: AchievementCategory }) {
  const Icon = CATEGORY_ICONS[category.id]

  return (
    <div className="rounded-2xl border border-line bg-input/40 p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-card text-brand ring-1 ring-line">
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[12.5px] font-bold text-ink">{category.label}</p>
            <p className="text-[10.5px] leading-relaxed text-muted">
              {category.description}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[16px] font-extrabold leading-none text-ink">
            {formatCount(category.current)}
          </p>
          <p className="mt-1 text-[8.5px] font-bold uppercase tracking-wider text-muted">
            {category.unlockedCount}/5 unlocked
          </p>
        </div>
      </div>

      <p className="mt-2.5 text-[10px] font-semibold text-muted">
        {category.nextTarget === null
          ? 'Every milestone in this category is unlocked.'
          : `Next milestone at ${formatCount(category.nextTarget)}.`}
      </p>

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {category.achievements.map((achievement) => (
          <AchievementRow key={achievement.id} achievement={achievement} />
        ))}
      </div>
    </div>
  )
}

/** Achievements card shown on the Profile tab. */
export function Achievements() {
  const { notify } = useApp()

  const [data, setData] = useState<AchievementsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let alive = true

    api
      .achievements()
      .then((next) => {
        if (!alive) return
        setData(next)
        setLoading(false)
        setRefreshing(false)
      })
      .catch((error: unknown) => {
        if (!alive) return
        setLoading(false)
        setRefreshing(false)
        notify(
          error instanceof Error
            ? error.message
            : 'Could not load your achievements',
          'error',
        )
      })

    return () => {
      alive = false
    }
  }, [reloadKey, notify])

  const totalUnlocked =
    data?.categories.reduce(
      (sum, category) => sum + category.unlockedCount,
      0,
    ) ?? 0
  const totalAchievements =
    data?.categories.reduce(
      (sum, category) => sum + category.achievements.length,
      0,
    ) ?? 0

  return (
    <section className="card mt-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
            <Trophy className="h-3.5 w-3.5 text-brand" />
            Achievements
          </h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            Milestones from your Friender activity. Locked badges show exactly
            how to earn them.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setRefreshing(true)
            setReloadKey((value) => value + 1)
          }}
          disabled={refreshing}
          aria-label="Refresh achievements"
          className="press grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-card text-muted hover:border-disabled hover:text-ink disabled:opacity-40"
        >
          <RefreshCw className={clsx('h-3.5 w-3.5', refreshing && 'animate-spin')} />
        </button>
      </div>

      {loading ? (
        <div className="mt-4 space-y-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="animate-pulse rounded-2xl border border-line p-3.5">
              <div className="h-3 w-1/3 rounded-full bg-input" />
              <div className="mt-2 h-2.5 w-2/3 rounded-full bg-input" />
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <div className="h-16 rounded-xl bg-input" />
                <div className="h-16 rounded-xl bg-input" />
              </div>
            </div>
          ))}
        </div>
      ) : data ? (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-brand/25 bg-brand/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-brand">
              {totalUnlocked} of {totalAchievements} unlocked
            </span>
            <span className="text-[10.5px] text-muted">
              {formatCount(data.stats.messagesSent)} messages ·{' '}
              {formatCount(data.stats.crewderJoined)} crews ·{' '}
              {formatCount(data.stats.eventsHosted)} hosted ·{' '}
              {formatCount(data.stats.eventsJoined)} joined ·{' '}
              {formatCount(data.stats.likesReceived)} likes ·{' '}
              {formatCount(data.stats.profileViews)} views
            </span>
          </div>

          <div className="mt-4 space-y-4">
            {data.categories.map((category) => (
              <CategoryBlock key={category.id} category={category} />
            ))}
          </div>
        </>
      ) : (
        <p className="mt-4 rounded-xl border border-line bg-input p-3 text-[11.5px] text-muted">
          Achievements could not be loaded. Tap refresh to try again.
        </p>
      )}
    </section>
  )
}

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Loader2, Users } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../lib/api'
import { pluralise } from '../lib/format'
import { useApp } from '../lib/store'
import type { PeopleMetPerson } from '../lib/types'
import { Avatar } from './Avatar'

function metLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'recently'
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

/**
 * Members the user shared a confirmed event with. It is the social side of
 * achievements: people you actually met, with a shortcut to like their profile.
 */
export function PeopleMet() {
  const { plansVersion, notify } = useApp()

  const [people, setPeople] = useState<PeopleMetPerson[] | null>(null)
  const [liking, setLiking] = useState<string | null>(null)

  useEffect(() => {
    let alive = true

    api
      .peopleMet()
      .then((next) => {
        if (alive) setPeople(next)
      })
      .catch((error: unknown) => {
        if (!alive) return
        setPeople([])
        notify(
          error instanceof Error ? error.message : 'Could not load the people you met',
          'error',
        )
      })

    return () => {
      alive = false
    }
  }, [plansVersion, notify])

  async function toggleLike(person: PeopleMetPerson) {
    if (liking) return
    setLiking(person.id)
    try {
      const result = await api.toggleLike(person.id)
      setPeople(
        (current) =>
          current?.map((row) =>
            row.id === person.id ? { ...row, likedByMe: result.liked } : row,
          ) ?? current,
      )
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Could not update this like',
        'error',
      )
    } finally {
      setLiking(null)
    }
  }

  return (
    <section className="card mt-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
            <Users className="h-3.5 w-3.5 text-brand" />
            People you’ve met
          </h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            Everyone who was at an event you joined or hosted, once the host
            confirmed it happened.
          </p>
        </div>
        {people && people.length > 0 ? (
          <span className="shrink-0 rounded-full border border-line bg-input px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted">
            {people.length}
          </span>
        ) : null}
      </div>

      {people === null ? (
        <div className="mt-3 space-y-2">
          {[0, 1].map((item) => (
            <div
              key={item}
              className="flex animate-pulse items-center gap-2.5 rounded-xl border border-line p-2.5"
            >
              <div className="h-9 w-9 rounded-full bg-input" />
              <div className="flex-1 space-y-1.5">
                <div className="h-2.5 w-1/3 rounded-full bg-input" />
                <div className="h-2 w-1/2 rounded-full bg-input" />
              </div>
            </div>
          ))}
        </div>
      ) : people.length === 0 ? (
        <p className="mt-3 rounded-xl border border-line bg-input p-3 text-[11.5px] leading-relaxed text-muted">
          Nobody yet. Join or host an event and, once it is confirmed as
          completed, the people there show up here.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {people.map((person) => (
            <li
              key={person.id}
              className="flex items-center gap-2.5 rounded-xl border border-line bg-input/50 p-2.5"
            >
              <Link
                to={`/user/${person.id}`}
                className="press flex min-w-0 flex-1 items-center gap-2.5 rounded-lg"
              >
                <Avatar user={person} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-semibold text-ink">
                    {person.displayName}
                  </p>
                  <p className="truncate text-[10.5px] text-muted">
                    @{person.handle} · {pluralise(person.sharedEvents, 'event')}{' '}
                    together · last {metLabel(person.lastSharedAt)}
                  </p>
                </div>
              </Link>

              <button
                type="button"
                onClick={() => void toggleLike(person)}
                disabled={liking === person.id}
                aria-label={
                  person.likedByMe
                    ? `Unlike ${person.displayName}`
                    : `Like ${person.displayName}`
                }
                title={person.likedByMe ? 'Remove like' : 'Like this profile'}
                className={clsx(
                  'press grid h-9 w-9 shrink-0 place-items-center rounded-full border',
                  person.likedByMe
                    ? 'border-danger/25 bg-danger/10 text-danger'
                    : 'border-line bg-card text-muted hover:border-danger/30 hover:text-danger',
                )}
              >
                {liking === person.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Heart
                    className={clsx('h-4 w-4', person.likedByMe && 'fill-danger')}
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

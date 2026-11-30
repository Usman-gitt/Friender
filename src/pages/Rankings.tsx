import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Crown, Loader2, Trophy } from 'lucide-react'
import clsx from 'clsx'
import { CrewderAvatar } from '../components/CrewderAvatar'
import { api } from '../lib/api'
import { useApp } from '../lib/store'
import type { CrewderRanking } from '../lib/types'

export function Rankings() {
  const { notify } = useApp()
  const [rows, setRows] = useState<CrewderRanking[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    api
      .crewderRankings()
      .then((next) => {
        if (!alive) return
        setRows(next)
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (!alive) return
        setLoading(false)
        notify(error instanceof Error ? error.message : 'Could not load rankings', 'error')
      })
    return () => {
      alive = false
    }
  }, [notify])

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight text-ink">Rankings</h1>
          <p className="mt-1 max-w-xl text-[12.5px] leading-relaxed text-muted">
            Every completed event adds 250 points to each attendee’s CREWDER.
            These are the crews leading the way.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brand/10 px-3 py-1.5 text-[11px] font-bold text-brand">
          <Trophy className="h-3.5 w-3.5" /> +250 per event
        </span>
      </div>

      <div className="card mt-5 overflow-hidden">
        <div className="grid grid-cols-[36px_minmax(0,1fr)_auto] gap-3 border-b border-line bg-input/60 px-4 py-2.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">
          <span>#</span>
          <span>CREWDER</span>
          <span className="text-right">Points</span>
        </div>
        {loading ? (
          <div className="p-8 text-center text-[12px] text-muted">
            <Loader2 className="mx-auto h-4 w-4 animate-spin text-brand" />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-2xl">🏆</p>
            <p className="mt-2 text-[13px] font-bold text-ink">No rankings yet</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
              Create a CREWDER and complete an event to put it on the board.
            </p>
            <Link
              to="/crewder"
              className="mt-4 inline-flex rounded-xl bg-brand px-4 py-2 text-[12px] font-bold text-white hover:bg-brand-hover"
            >
              Browse CREWDERs
            </Link>
          </div>
        ) : (
          <ol>
            {rows.map((row, index) => (
              <li
                key={row.id}
                className={clsx(
                  'grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line px-4 py-3 last:border-b-0',
                  index % 2 === 1 && 'bg-input/30',
                )}
              >
                <span
                  className={clsx(
                    'grid h-7 w-7 place-items-center rounded-lg text-[11px] font-extrabold',
                    row.position === 1
                      ? 'bg-brand text-white'
                      : 'bg-badge text-muted',
                  )}
                >
                  {row.position === 1 ? <Crown className="h-3.5 w-3.5" /> : row.position}
                </span>
                <Link to={`/crewder/${row.id}`} className="press flex min-w-0 items-center gap-2.5">
                  <CrewderAvatar badge={row.badge} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] font-bold text-ink hover:underline">
                      {row.name}
                    </span>
                    <span className="block text-[10px] text-muted">
                      {row.memberCount}/{row.maxMembers} members
                    </span>
                  </span>
                </Link>
                <span className="text-right text-[14px] font-extrabold text-brand">
                  {row.rankPoints.toLocaleString()}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <p className="mt-3 text-center text-[10.5px] text-disabled">
        Rank points come from host-confirmed completed events only.
      </p>
    </div>
  )
}

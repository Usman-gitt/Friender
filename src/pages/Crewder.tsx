import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Crown,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import { Avatar } from '../components/Avatar'
import { CrewderAvatar } from '../components/CrewderAvatar'
import { CrewderChat } from '../components/CrewderChat'
import { Button, IconButton, Pill } from '../components/ui'
import { api } from '../lib/api'
import { CREWDER_BADGES } from '../lib/crewder'
import { useApp } from '../lib/store'
import type {
  Crewder,
  CrewderBadgeId,
  CrewderDetail,
  CrewderInvite,
  CrewderVisibility,
} from '../lib/types'

type Filter = 'all' | 'open' | 'invite' | 'mine' | 'invites'

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All CREWDERs' },
  { id: 'open', label: 'Open' },
  { id: 'invite', label: 'Invite only' },
  { id: 'mine', label: 'My CREWDER' },
  { id: 'invites', label: 'Invites' },
]

function CrewderForm({
  initial,
  onSave,
  onClose,
  busy,
}: {
  initial?: CrewderDetail | null
  onSave: (input: {
    name: string
    description: string
    maxMembers: number
    visibility: CrewderVisibility
    badge: CrewderBadgeId | ''
  }) => void
  onClose: () => void
  busy: boolean
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [maxMembers, setMaxMembers] = useState(initial?.maxMembers ?? 8)
  const [visibility, setVisibility] = useState<CrewderVisibility>(
    initial?.visibility ?? 'open',
  )
  const [badge, setBadge] = useState<CrewderBadgeId | ''>(initial?.badge ?? '')

  function submit(event: FormEvent) {
    event.preventDefault()
    if (name.trim().length < 2) return
    onSave({
      name: name.trim(),
      description: description.trim(),
      maxMembers,
      visibility,
      badge,
    })
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/40 p-4 backdrop-blur-sm">
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        className="card w-full max-w-md p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand">
              {initial ? 'Edit CREWDER' : 'New CREWDER'}
            </p>
            <h2 className="mt-1 text-[18px] font-extrabold tracking-tight text-ink">
              {initial ? 'Update your crew' : 'Start a crew'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="press grid h-8 w-8 place-items-center rounded-full border border-line bg-input text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="mt-4 block text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          Name
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={32}
            required
            className="mt-1.5 w-full rounded-xl border border-line bg-input px-3 py-2.5 text-[13px] font-semibold normal-case tracking-normal text-ink outline-none focus:border-brand focus:bg-card"
            placeholder="Sunday Walkers"
          />
        </label>

        <label className="mt-3 block text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          Description <span className="normal-case text-disabled">(optional)</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={160}
            rows={2}
            className="mt-1.5 w-full resize-none rounded-xl border border-line bg-input px-3 py-2.5 text-[12px] font-normal normal-case tracking-normal leading-relaxed text-ink outline-none focus:border-brand focus:bg-card"
            placeholder="Casual walks, good company."
          />
        </label>

        <label className="mt-3 block text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          Size · {maxMembers} members
          <input
            type="range"
            min={4}
            max={12}
            value={maxMembers}
            onChange={(event) => setMaxMembers(Number(event.target.value))}
            className="mt-2 w-full"
          />
        </label>

        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            Who can join
          </p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {(['open', 'invite'] as CrewderVisibility[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setVisibility(value)}
                className={clsx(
                  'press rounded-xl border px-3 py-2 text-[11.5px] font-bold',
                  visibility === value
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-line bg-input text-muted hover:border-disabled',
                )}
              >
                {value === 'open' ? 'Open to everyone' : 'Invite only'}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            Crew picture <span className="normal-case text-disabled">(optional)</span>
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setBadge('')}
              aria-label="No CREWDER picture"
              title="No picture"
              className={clsx(
                'press h-10 w-10 overflow-hidden rounded-xl ring-1',
                badge === '' ? 'ring-2 ring-brand' : 'ring-line',
              )}
            >
              <img src="/no-crewder-pfp.svg" alt="" className="h-full w-full object-cover" />
            </button>
            {CREWDER_BADGES.map((option) => {
              const Icon = option.icon
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setBadge(option.id)}
                  aria-label={`${option.label} badge`}
                  title={option.label}
                  className={clsx(
                    'press grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br text-white ring-1',
                    option.tile,
                    badge === option.id ? 'ring-2 ring-brand' : 'ring-line',
                  )}
                >
                  <Icon className="h-4 w-4" />
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-5 flex gap-2">
          <Button type="button" variant="secondary" full onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" full disabled={busy || name.trim().length < 2}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {initial ? 'Save' : 'Create CREWDER'}
          </Button>
        </div>
      </form>
    </div>
  )
}

function CrewderCard({
  crewder,
  onOpen,
  onJoin,
  busy,
}: {
  crewder: Crewder
  onOpen: () => void
  onJoin: () => void
  busy: boolean
}) {
  return (
    <li className="card flex items-center gap-3 p-4">
      <button type="button" onClick={onOpen} className="press shrink-0">
        <CrewderAvatar badge={crewder.badge} size="md" />
      </button>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          className="block max-w-full truncate text-left text-[13.5px] font-bold text-ink hover:underline"
        >
          {crewder.name}
        </button>
        <p className="mt-0.5 line-clamp-1 text-[11px] text-muted">
          {crewder.description || 'No description yet'}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Pill>
            {crewder.visibility === 'open' ? 'Open' : <Lock className="h-2.5 w-2.5" />}
            {crewder.visibility === 'invite' ? 'Invite only' : null}
          </Pill>
          <span className="text-[10px] font-semibold text-muted">
            {crewder.memberCount}/{crewder.maxMembers} members
          </span>
          <span className="text-[10px] font-bold text-brand">
            {crewder.rankPoints.toLocaleString()} pts
          </span>
        </div>
      </div>
      {crewder.canJoin ? (
        <Button size="sm" onClick={onJoin} disabled={busy}>
          {crewder.hasInvite ? 'Accept' : 'Join'}
        </Button>
      ) : (
        <Button size="sm" variant="secondary" onClick={onOpen}>
          {crewder.isMember ? 'Open' : 'View'}
        </Button>
      )}
    </li>
  )
}

export function Crewder() {
  const { crewderId } = useParams<{ crewderId?: string }>()
  const navigate = useNavigate()
  const { me, notify, syncCrewderUnread, crewderUnreadTotal } = useApp()

  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [crewders, setCrewders] = useState<Crewder[]>([])
  const [invites, setInvites] = useState<CrewderInvite[]>([])
  const [detail, setDetail] = useState<CrewderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<CrewderDetail | null>(null)
  const [formBusy, setFormBusy] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteText, setDeleteText] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [friends, setFriends] = useState<Array<{ id: string; displayName: string; handle: string; avatarEmoji: string; avatarColor: string; avatarUrl: string | null }>>([])
  const [version, setVersion] = useState(0)

  const refresh = useCallback(() => setVersion((value) => value + 1), [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    const params =
      filter === 'mine'
        ? { scope: 'mine' as const }
        : filter === 'invites'
          ? { scope: 'invites' as const }
          : { visibility: filter === 'all' ? ('all' as const) : filter }
    Promise.all([api.crewders(params), api.crewderInvites()])
      .then(([rows, pending]) => {
        if (!alive) return
        setCrewders(rows)
        setInvites(pending)
        setLoading(false)
        void syncCrewderUnread()
      })
      .catch((error: unknown) => {
        if (!alive) return
        setLoading(false)
        notify(error instanceof Error ? error.message : 'Could not load CREWDERs', 'error')
      })
    return () => {
      alive = false
    }
  }, [filter, version, notify, syncCrewderUnread])

  useEffect(() => {
    if (!crewderId) {
      setDetail(null)
      return
    }
    let alive = true
    setDetailLoading(true)
    api
      .crewder(crewderId)
      .then((next) => {
        if (!alive) return
        setDetail(next)
        setDetailLoading(false)
      })
      .catch((error: unknown) => {
        if (!alive) return
        setDetail(null)
        setDetailLoading(false)
        notify(error instanceof Error ? error.message : 'Could not open this CREWDER', 'error')
      })
    return () => {
      alive = false
    }
  }, [crewderId, version, notify])

  useEffect(() => {
    if (!detail?.canManage) return
    let alive = true
    api.friends().then((rows) => { if (alive) setFriends(rows) }).catch(() => undefined)
    return () => { alive = false }
  }, [detail?.canManage, detail?.id])

  const query = search.trim().toLowerCase()
  const visible = crewders.filter((crewder) =>
    query
      ? crewder.name.toLowerCase().includes(query) ||
        crewder.description.toLowerCase().includes(query)
      : true,
  )

  async function save(input: {
    name: string
    description: string
    maxMembers: number
    visibility: CrewderVisibility
    badge: CrewderBadgeId | ''
  }) {
    setFormBusy(true)
    try {
      if (editing) {
        const updated = await api.updateCrewder(editing.id, input)
        notify('CREWDER updated')
        setDetail(updated)
      } else {
        const created = await api.createCrewder(input)
        notify('CREWDER created — welcome to your new crew 🎉')
        setFormOpen(false)
        navigate(`/crewder/${created.id}`)
      }
      setFormOpen(false)
      setEditing(null)
      refresh()
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save the CREWDER', 'error')
    } finally {
      setFormBusy(false)
    }
  }

  async function runAction(action: () => Promise<unknown>, success: string) {
    setActionBusy(true)
    try {
      await action()
      notify(success)
      refresh()
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update the CREWDER', 'error')
    } finally {
      setActionBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight text-ink">CREWDER</h1>
          <p className="mt-1 max-w-xl text-[12.5px] leading-relaxed text-muted">
            Small crews for the people you meet at plans. Complete events together
            to earn 250 rank points for your crew.
          </p>
        </div>
        <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
          <Plus className="h-4 w-4" /> New CREWDER
        </Button>
      </div>

      {crewderUnreadTotal > 0 ? (
        <button
          type="button"
          onClick={() => setFilter('invites')}
          className="press mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-brand/25 bg-brand/10 px-4 py-2.5 text-left text-[11.5px] font-semibold text-brand"
        >
          <span>
            {crewderUnreadTotal} new CREWDER notification{crewderUnreadTotal === 1 ? '' : 's'} — invites and crew messages
          </span>
          <span className="shrink-0">View →</span>
        </button>
      ) : null}

      <div className="mt-5 flex flex-wrap gap-1.5">
        {FILTERS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => {
              setFilter(entry.id)
              if (entry.id !== 'mine' && entry.id !== 'invites') navigate('/crewder')
            }}
            className={clsx(
              'press rounded-xl border px-3 py-1.5 text-[11.5px] font-bold',
              filter === entry.id
                ? 'border-brand bg-brand text-white'
                : 'border-line bg-card text-muted hover:border-disabled hover:text-ink',
            )}
          >
            {entry.label}
            {entry.id === 'invites' && invites.length > 0 ? ` · ${invites.length}` : ''}
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-card px-3">
        <Search className="h-3.5 w-3.5 shrink-0 text-disabled" />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search CREWDERs"
          aria-label="Search CREWDERs"
          className="h-10 w-full bg-transparent text-[12px] text-ink outline-none placeholder:text-disabled"
        />
      </div>

      {filter === 'invites' ? (
        <ul className="mt-4 space-y-2">
          {invites.length === 0 ? (
            <li className="card p-5 text-center text-[12px] text-muted">
              No invitations waiting for you right now.
            </li>
          ) : (
            invites.map((invite) => (
              <li key={invite.id} className="card flex items-center gap-3 p-4">
                <CrewderAvatar badge={invite.badge} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-bold text-ink">{invite.crewderName}</p>
                  <p className="text-[10.5px] text-muted">
                    Invited by {invite.inviter.displayName} · {invite.memberCount} members
                  </p>
                  {invite.expiresAt ? (
                    <p className="text-[10px] text-disabled">
                      Expires {new Date(invite.expiresAt).toLocaleDateString()}
                    </p>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  disabled={actionBusy}
                  onClick={() =>
                    void runAction(
                      () => api.decideCrewderInvite(invite.crewderId, invite.id, 'accept'),
                      'You joined the CREWDER',
                    )
                  }
                >
                  Accept
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={actionBusy}
                  onClick={() =>
                    void runAction(
                      () => api.decideCrewderInvite(invite.crewderId, invite.id, 'decline'),
                      'Invitation declined',
                    )
                  }
                >
                  Decline
                </Button>
              </li>
            ))
          )}
        </ul>
      ) : (
        <ul className="mt-4 space-y-2">
          {loading ? (
            <li className="card p-8 text-center text-[12px] text-muted">
              <Loader2 className="mx-auto h-4 w-4 animate-spin text-brand" />
            </li>
          ) : visible.length === 0 ? (
            <li className="card p-6 text-center">
              <p className="text-2xl">🫂</p>
              <p className="mt-2 text-[13px] font-bold text-ink">No CREWDERs here yet</p>
              <p className="mt-1 text-[11.5px] text-muted">
                Create one from your completed plans, or browse another filter.
              </p>
            </li>
          ) : (
            visible.map((crewder) => (
              <CrewderCard
                key={crewder.id}
                crewder={crewder}
                busy={actionBusy}
                onOpen={() => navigate(`/crewder/${crewder.id}`)}
                onJoin={() =>
                  void runAction(
                    () => api.joinCrewder(crewder.id),
                    'Welcome to the CREWDER 🎉',
                  )
                }
              />
            ))
          )}
        </ul>
      )}

      {crewderId ? (
        <section className="mt-6 border-t border-line pt-5">
          <div className="flex items-center justify-between gap-2">
            <IconButton label="Back to CREWDERs" onClick={() => navigate('/crewder')}>
              <ArrowLeft className="h-4 w-4" />
            </IconButton>
            {detail?.canManage ? (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => { setEditing(detail); setFormOpen(true) }}
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => { setDeleteText(''); setDeleteOpen(true) }}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </Button>
              </div>
            ) : null}
          </div>

          {detailLoading ? (
            <div className="card mt-3 p-8 text-center text-[12px] text-muted">
              <Loader2 className="mx-auto h-4 w-4 animate-spin text-brand" />
            </div>
          ) : detail ? (
            <>
              <div className="card mt-3 flex flex-wrap items-start gap-4 p-5">
                <CrewderAvatar badge={detail.badge} size="lg" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-[20px] font-extrabold tracking-tight text-ink">
                    {detail.name}
                  </h2>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    {detail.description || 'This crew has not written a description yet.'}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Pill>{detail.visibility === 'open' ? 'Open to everyone' : 'Invite only'}</Pill>
                    <span className="text-[11px] font-semibold text-muted">
                      {detail.memberCount}/{detail.maxMembers} members
                    </span>
                    <span className="text-[11px] font-bold text-brand">
                      {detail.rankPoints.toLocaleString()} rank points
                    </span>
                    {detail.isMember ? (
                      <span className="text-[11px] font-semibold text-success">
                        You · {detail.myRankPoints.toLocaleString()} pts
                      </span>
                    ) : null}
                  </div>
                </div>
                {detail.isMember && !detail.canManage ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={actionBusy}
                    onClick={() =>
                      void runAction(() => api.leaveCrewder(detail.id), 'You left the CREWDER')
                    }
                  >
                    Leave
                  </Button>
                ) : null}
                {detail.canJoin ? (
                  <Button
                    size="sm"
                    disabled={actionBusy}
                    onClick={() =>
                      void runAction(() => api.joinCrewder(detail.id), 'Welcome to the CREWDER 🎉')
                    }
                  >
                    {detail.hasInvite ? 'Accept invitation' : 'Join CREWDER'}
                  </Button>
                ) : null}
              </div>

              {detail.isMember ? <CrewderChat key={detail.id} crewderId={detail.id} /> : null}

              {detail.canManage ? (
                <section className="card mt-4 p-5">
                  <h3 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                    <UserPlus className="h-3.5 w-3.5 text-brand" /> Invite friends
                  </h3>
                  {friends.length === 0 ? (
                    <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                      Add friends from a profile first, then invite them here.
                    </p>
                  ) : (
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {friends
                        .filter((friend) => !detail.members.some((member) => member.id === friend.id))
                        .map((friend) => (
                          <li
                            key={friend.id}
                            className="flex items-center gap-2 rounded-xl border border-line bg-input p-2"
                          >
                            <Avatar user={friend} size="xs" />
                            <span className="max-w-[120px] truncate text-[11px] font-semibold text-ink">
                              {friend.displayName}
                            </span>
                            <button
                              type="button"
                              disabled={actionBusy || detail.members.length >= detail.maxMembers}
                              onClick={() =>
                                void runAction(
                                  () => api.inviteToCrewder(detail.id, friend.id),
                                  `Invitation sent to ${friend.displayName.split(' ')[0]}`,
                                )
                              }
                              className="press rounded-lg border border-brand/30 bg-brand/10 px-2 py-1 text-[10px] font-bold text-brand disabled:opacity-40"
                            >
                              Invite
                            </button>
                          </li>
                        ))}
                    </ul>
                  )}
                </section>
              ) : null}

              <section className="card mt-4 p-5">
                <h3 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                  <Users className="h-3.5 w-3.5 text-brand" /> Members
                </h3>
                <ul className="mt-3 space-y-2">
                  {detail.members.map((member) => (
                    <li key={member.id} className="flex items-center gap-2.5">
                      <Link to={`/user/${member.id}`} className="press"><Avatar user={member} size="sm" /></Link>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-ink">
                          {member.id === me?.id ? `${member.displayName} (you)` : member.displayName}
                        </p>
                        <p className="text-[10px] text-muted">
                          @{member.handle} · {member.rankPoints.toLocaleString()} pts
                        </p>
                      </div>
                      {member.isOwner ? (
                        <Crown className="h-4 w-4 text-brand" />
                      ) : detail.canManage ? (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() =>
                            void runAction(
                              () => api.kickFromCrewder(detail.id, member.id),
                              `${member.displayName.split(' ')[0]} was removed`,
                            )
                          }
                          aria-label={`Remove ${member.displayName}`}
                          className="press grid h-8 w-8 place-items-center rounded-lg border border-line bg-card text-muted hover:border-danger/30 hover:text-danger disabled:opacity-40"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            </>
          ) : (
            <p className="card mt-3 p-6 text-center text-[12px] text-muted">
              This CREWDER is not available.
            </p>
          )}
        </section>
      ) : null}

      {deleteOpen && detail ? (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/40 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="crewder-delete-title"
            className="card w-full max-w-md p-5"
          >
            <h2 id="crewder-delete-title" className="text-[18px] font-extrabold tracking-tight text-ink">
              Delete this CREWDER?
            </h2>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              Type the CREWDER name exactly to confirm:{' '}
              <strong className="font-bold text-ink">{detail.name}</strong>
            </p>
            <input
              value={deleteText}
              onChange={(event) => setDeleteText(event.target.value)}
              autoFocus
              aria-label="CREWDER name to confirm"
              className="mt-3 w-full rounded-xl border border-line bg-input px-3 py-2.5 text-[13px] font-semibold text-ink outline-none focus:border-danger focus:bg-card"
              placeholder={detail.name}
            />
            <p className="mt-2 text-[10.5px] leading-relaxed text-danger">
              This cannot be undone. The name is case sensitive — capital letters and
              spaces must match exactly.
            </p>
            <div className="mt-4 flex gap-2">
              <Button
                type="button"
                variant="secondary"
                full
                onClick={() => { setDeleteOpen(false); setDeleteText('') }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                full
                disabled={deleteBusy || deleteText !== detail.name}
                onClick={() => {
                  setDeleteBusy(true)
                  void api
                    .deleteCrewder(detail.id)
                    .then(() => {
                      setDeleteOpen(false)
                      setDeleteText('')
                      notify('CREWDER deleted')
                      navigate('/crewder')
                    })
                    .catch((error: unknown) => {
                      notify(
                        error instanceof Error ? error.message : 'Could not delete the CREWDER',
                        'error',
                      )
                    })
                    .finally(() => setDeleteBusy(false))
                }}
              >
                {deleteBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                Delete CREWDER
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {formOpen ? (
        <CrewderForm
          initial={editing}
          busy={formBusy}
          onClose={() => { setFormOpen(false); setEditing(null) }}
          onSave={(input) => void save(input)}
        />
      ) : null}
    </div>
  )
}

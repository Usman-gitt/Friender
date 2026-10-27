import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { EmptyState, PageHeader } from '../components/EmptyState'
import { PlanCard } from '../components/PlanCard'
import { api } from '../lib/api'
import { useApp } from '../lib/store'
import type { Plan } from '../lib/types'

type Tab = 'going' | 'requested' | 'hosting'

export function MyPlans() {
  const { me, plansVersion, notify } = useApp()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('going')
  const [going, setGoing] = useState<Plan[]>([])
  const [requested, setRequested] = useState<Plan[]>([])
  const [hosting, setHosting] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!me) return
    let alive = true

    Promise.all([api.myPlans('going'), api.myPlans('requested'), api.myPlans('hosting')])
      .then(([goingPlans, requestedPlans, hostingPlans]) => {
        if (!alive) return
        setGoing(goingPlans)
        setRequested(requestedPlans)
        setHosting(hostingPlans)
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (!alive) return
        setGoing([])
        setRequested([])
        setHosting([])
        setLoading(false)
        notify(error instanceof Error ? error.message : 'Could not load your plans', 'error')
      })

    return () => {
      alive = false
    }
  }, [me, plansVersion, notify])

  if (!me) return null

  const plans = tab === 'going' ? going : tab === 'requested' ? requested : hosting
  const pendingTotal = requested.length

  return (
    <div>
      <PageHeader title="Your plans" subtitle="Everything you joined, asked for, or hosted." />

      <div className="mt-5 inline-flex gap-1 rounded-xl border border-line bg-input p-1">
        {(
          [
            { id: 'going' as const, label: 'Going', count: going.length },
            { id: 'requested' as const, label: 'Requested', count: pendingTotal },
            { id: 'hosting' as const, label: 'Hosting', count: hosting.length },
          ]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={clsx(
              'press rounded-lg px-4 py-2 text-[12px] font-bold transition-colors',
              tab === item.id ? 'bg-brand text-white' : 'text-muted hover:text-ink',
            )}
          >
            {item.label}
            <span
              className={clsx(
                'ml-1.5 text-[10px]',
                tab === item.id ? 'text-white/70' : 'text-disabled',
              )}
            >
              {loading ? '·' : item.count}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="card animate-pulse p-4">
                <div className="flex items-start gap-3">
                  <div className="h-12 w-12 shrink-0 rounded-2xl bg-input" />
                  <div className="flex-1 space-y-2">
                    <div className="h-2.5 w-2/5 rounded-full bg-input" />
                    <div className="h-3.5 w-4/5 rounded-full bg-input" />
                    <div className="h-2.5 w-3/5 rounded-full bg-input" />
                  </div>
                </div>
                <div className="mt-4 h-1 rounded-full bg-input" />
              </div>
            ))}
          </div>
        ) : plans.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {plans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} />
            ))}
          </div>
        ) : tab === 'going' ? (
          <EmptyState
            emoji="🎟️"
            title="You haven’t joined anything"
            description="Plans posted by people nearby will appear here once you join them."
            actionLabel="Browse nearby plans"
            onAction={() => navigate('/')}
          />
        ) : tab === 'requested' ? (
          <EmptyState
            emoji="⏳"
            title="No pending requests"
            description="When a host needs to approve joins, your requests wait here until they answer."
            actionLabel="Find plans to ask for"
            onAction={() => navigate('/')}
          />
        ) : (
          <EmptyState
            emoji="📣"
            title="You’re not hosting anything"
            description="Post a plan and it becomes visible to everyone inside your radius."
            actionLabel="Create a plan"
            onAction={() => navigate('/create')}
          />
        )}
      </div>
    </div>
  )
}

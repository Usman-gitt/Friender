import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MapPin, RefreshCw } from 'lucide-react'
import { EmptyState } from '../components/EmptyState'
import { PlanCard } from '../components/PlanCard'
import { api } from '../lib/api'
import { formatDistance } from '../lib/format'
import { useApp } from '../lib/store'
import type { Plan } from '../lib/types'

export function Discover() {
  const { me, center, plansVersion, notify } = useApp()
  const navigate = useNavigate()

  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!me) return
    let alive = true

    api
      .nearbyPlans({ lat: center.lat, lng: center.lng, radius: me.radiusM })
      .then((next) => {
        if (!alive) return
        setPlans(next)
        setLoading(false)
        setRefreshing(false)
      })
      .catch((error: unknown) => {
        if (!alive) return
        setPlans([])
        setLoading(false)
        setRefreshing(false)
        notify(error instanceof Error ? error.message : 'Could not load nearby plans', 'error')
      })

    return () => {
      alive = false
    }
  }, [me, center, plansVersion, reloadKey, notify])

  const refresh = useCallback(() => {
    setRefreshing(true)
    setReloadKey((value) => value + 1)
  }, [])

  if (!me) return null

  return (
    <div>
      <header>
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Nearby</p>
        <h1 className="mt-1 text-[30px] font-extrabold leading-tight tracking-tight text-ink">
          Plans around you
        </h1>
        <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-muted">
          <MapPin className="h-3.5 w-3.5 text-brand" />
          {me.locationLabel} · within {formatDistance(me.radiusM)}
        </p>
      </header>

      <section className="mt-7">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
            {loading
              ? 'Finding plans'
              : plans.length > 0
                ? `${plans.length} upcoming ${plans.length === 1 ? 'plan' : 'plans'}`
                : 'Upcoming plans'}
          </h2>
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="press inline-flex items-center gap-1 text-[10.5px] font-semibold text-muted hover:text-ink disabled:opacity-40"
          >
            <RefreshCw className={refreshing ? 'h-3 w-3 animate-spin' : 'h-3 w-3'} />
            refresh
          </button>
        </div>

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
        ) : plans.length === 0 ? (
          <EmptyState
            emoji="📍"
            title="No plans near you yet"
            description="Nobody has posted anything inside your radius. Start the first plan and nearby people can join you."
            actionLabel="Post the first plan"
            onAction={() => navigate('/create')}
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {plans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} />
            ))}
          </div>
        )}
      </section>

      <section className="mt-8 grid gap-3 sm:grid-cols-3">
        {[
          { step: '01', title: 'Post a plan', body: 'An activity, a time, a meeting spot.' },
          { step: '02', title: 'People nearby see it', body: 'Only inside their discovery radius.' },
          { step: '03', title: 'They join in one tap', body: 'Show up, say hi, and enjoy the plan together.' },
        ].map((item) => (
          <div key={item.step} className="card p-4">
            <p className="text-[10px] font-bold tracking-[0.2em] text-disabled">{item.step}</p>
            <p className="mt-2 text-[12.5px] font-bold text-ink">{item.title}</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{item.body}</p>
          </div>
        ))}
      </section>
    </div>
  )
}

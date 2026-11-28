import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Globe2, MapPin, RefreshCw } from 'lucide-react'
import { EmptyState } from '../components/EmptyState'
import { PlanCard } from '../components/PlanCard'
import { api } from '../lib/api'
import { formatDistance } from '../lib/format'
import { useApp } from '../lib/store'
import type { CityOption, Plan } from '../lib/types'

interface CityChoice {
  city: string
  country: string
}

function cityKey(choice: CityChoice): string {
  return `${choice.city}\u0000${choice.country}`
}

export function Discover() {
  const { me, center, plansVersion, notify } = useApp()
  const navigate = useNavigate()

  const [plans, setPlans] = useState<Plan[]>([])
  const [cities, setCities] = useState<CityOption[]>([])
  const [selectedCity, setSelectedCity] = useState<CityChoice | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!me) return
    let alive = true

    api
      .planCities()
      .then((next) => {
        if (alive) setCities(next)
      })
      .catch(() => {
        // The city picker is optional; the nearby feed still works without it.
      })

    return () => {
      alive = false
    }
  }, [me, plansVersion, reloadKey])

  useEffect(() => {
    if (!me) return
    let alive = true

    api
      .nearbyPlans({
        lat: center.lat,
        lng: center.lng,
        radius: me.radiusM,
        city: selectedCity?.city,
        country: selectedCity?.country,
      })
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
        notify(
          error instanceof Error ? error.message : 'Could not load plans',
          'error',
        )
      })

    return () => {
      alive = false
    }
  }, [me, center, plansVersion, reloadKey, selectedCity, notify])

  const refresh = useCallback(() => {
    setRefreshing(true)
    setLoading(true)
    setReloadKey((value) => value + 1)
  }, [])

  const selectedKey = selectedCity ? cityKey(selectedCity) : ''

  const cityChoices = useMemo(() => {
    const choices = cities.map((option) => ({
      key: cityKey(option),
      city: option.city,
      country: option.country,
      count: option.count,
    }))
    if (
      selectedCity &&
      !choices.some((choice) => choice.key === selectedKey)
    ) {
      choices.unshift({
        key: selectedKey,
        city: selectedCity.city,
        country: selectedCity.country,
        count: 0,
      })
    }
    return choices
  }, [cities, selectedCity, selectedKey])

  if (!me) return null

  const cityLabel = selectedCity
    ? `${selectedCity.city}, ${selectedCity.country}`
    : null

  return (
    <div>
      <header>
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">
          {selectedCity ? 'City' : 'Nearby'}
        </p>
        <h1 className="mt-1 text-[30px] font-extrabold leading-tight tracking-tight text-ink">
          {selectedCity ? `Plans in ${selectedCity.city}` : 'Plans around you'}
        </h1>
        <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-muted">
          {selectedCity ? (
            <>
              <Globe2 className="h-3.5 w-3.5 text-brand" />
              {cityLabel} · city-wide, any distance from you
            </>
          ) : (
            <>
              <MapPin className="h-3.5 w-3.5 text-brand" />
              {me.locationLabel} · within {formatDistance(me.radiusM)}
            </>
          )}
        </p>
      </header>

      <section className="mt-5">
        <label
          htmlFor="city-filter"
          className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted"
        >
          Browse a city
        </label>
        <div className="relative">
          <Globe2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <select
            id="city-filter"
            value={selectedKey}
            onChange={(event) => {
              const choice = cityChoices.find(
                (item) => item.key === event.target.value,
              )
              setLoading(true)
              setSelectedCity(
                choice ? { city: choice.city, country: choice.country } : null,
              )
            }}
            className="press h-11 w-full appearance-none rounded-xl border border-line bg-card pl-9 pr-9 text-[13px] font-semibold text-ink outline-none hover:border-disabled focus:border-brand"
          >
            <option value="">Near me · {me.locationLabel}</option>
            {cityChoices.map((choice) => (
              <option key={choice.key} value={choice.key}>
                {choice.city}, {choice.country}
                {choice.count > 0
                  ? ` · ${choice.count} ${choice.count === 1 ? 'plan' : 'plans'}`
                  : ''}
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-muted">
            ▾
          </span>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
          Going somewhere else? Pick that city to see plans there, even outside
          your discovery radius.
        </p>
      </section>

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
          selectedCity ? (
            <EmptyState
              emoji="🌍"
              title={`No plans in ${selectedCity.city} yet`}
              description={`Nobody has posted an upcoming plan in ${selectedCity.city}. Try another city, or switch back to plans near you.`}
              actionLabel="Browse nearby plans"
              onAction={() => {
                setLoading(true)
                setSelectedCity(null)
              }}
            />
          ) : (
            <EmptyState
              emoji="📍"
              title="No plans near you yet"
              description="Nobody has posted anything inside your radius. Start the first plan and nearby people can join you."
              actionLabel="Post the first plan"
              onAction={() => navigate('/create')}
            />
          )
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
          { step: '02', title: 'People see it', body: 'Nearby, or in the city they pick.' },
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

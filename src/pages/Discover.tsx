import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Globe2, MapPin } from 'lucide-react'
import { EmptyState } from '../components/EmptyState'
import { PlanSwipeDeck } from '../components/PlanSwipeDeck'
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
    <div className="mx-auto flex min-h-[calc(100dvh_-_11rem)] max-w-[500px] flex-col">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">
            {selectedCity ? 'City' : 'Nearby'}
          </p>
          <h1 className="mt-0.5 text-[25px] font-extrabold leading-tight tracking-tight text-ink sm:text-[28px]">
            {selectedCity ? `Plans in ${selectedCity.city}` : 'Plans around you'}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-[12px] text-muted">
            {selectedCity ? (
              <>
                <Globe2 className="h-3.5 w-3.5 shrink-0 text-brand" />
                <span className="truncate">{cityLabel} · city-wide</span>
              </>
            ) : (
              <>
                <MapPin className="h-3.5 w-3.5 shrink-0 text-brand" />
                <span className="truncate">
                  {me.locationLabel} · within {formatDistance(me.radiusM)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="w-full sm:w-[250px]">
          <label
            htmlFor="city-filter"
            className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-muted"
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
              className="press h-10 w-full appearance-none rounded-xl border border-line bg-card pl-9 pr-8 text-[12.5px] font-semibold text-ink outline-none hover:border-disabled focus:border-brand"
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
        </div>
      </header>

      <section className="mt-4 flex flex-1 flex-col">
        {loading ? (
          <div className="relative mt-1 w-full flex-1 min-h-[320px] max-h-[580px] animate-pulse rounded-[1.25rem] border border-line bg-card p-5">
            <div className="flex items-center justify-between">
              <div className="h-6 w-24 rounded-full bg-input" />
              <div className="h-3 w-20 rounded-full bg-input" />
            </div>
            <div className="mt-6 h-7 w-4/5 rounded-lg bg-input" />
            <div className="mt-3 h-3 w-full rounded-full bg-input" />
            <div className="mt-2 h-3 w-3/4 rounded-full bg-input" />
            <div className="mt-6 grid grid-cols-2 gap-3">
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="h-3 w-full rounded-full bg-input" />
              ))}
            </div>
            <div className="mt-auto flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-input" />
              <div className="h-3 w-28 rounded-full bg-input" />
            </div>
          </div>
        ) : plans.length === 0 ? (
          <div className="flex flex-1 items-center justify-center py-2">
            <div className="w-full">
              {selectedCity ? (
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
              )}
            </div>
          </div>
        ) : (
          <PlanSwipeDeck
            key={me.id}
            plans={plans}
            onRefresh={refresh}
            refreshing={refreshing}
          />
        )}
      </section>
    </div>
  )
}

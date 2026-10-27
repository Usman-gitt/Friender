import type { Point } from './types'

export interface EstimatedLocation extends Point {
  /** Full address line from the geocoder, e.g. "Aleje Jerozolimskie 54, Warsaw". */
  address: string
  /** Street/neighbourhood/town — safe to show to accepted members. */
  areaLabel: string
  city: string
  country: string
}

interface NominatimAddress {
  house_number?: string
  road?: string
  pedestrian?: string
  neighbourhood?: string
  suburb?: string
  quarter?: string
  city_district?: string
  borough?: string
  village?: string
  town?: string
  city?: string
  municipality?: string
  county?: string
  state?: string
  country?: string
}

interface NominatimResponse {
  display_name?: string
  address?: NominatimAddress
}

const cache = new Map<string, EstimatedLocation>()
let lastRequestAt = 0

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function first(...values: Array<string | undefined>): string {
  return values.find((value) => Boolean(value)) ?? ''
}

function keyFor(point: Point): string {
  return `${point.lat.toFixed(4)},${point.lng.toFixed(4)}`
}

/**
 * Reverse geocode a map point with OpenStreetMap Nominatim.
 *
 * The result intentionally exposes a human-readable address instead of raw
 * coordinates. Requests are cached by ~10 m and lightly throttled to respect
 * Nominatim's public usage policy.
 */
export async function reverseGeocode(
  point: Point,
  signal?: AbortSignal,
): Promise<EstimatedLocation> {
  const key = keyFor(point)
  const cached = cache.get(key)
  if (cached) return cached

  const sinceLast = Date.now() - lastRequestAt
  if (sinceLast < 1100) await wait(1100 - sinceLast)
  lastRequestAt = Date.now()

  const params = new URLSearchParams({
    format: 'jsonv2',
    lat: String(point.lat),
    lon: String(point.lng),
    zoom: '18',
    addressdetails: '1',
    'accept-language': 'en',
  })

  let response: Response
  try {
    response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, {
      signal,
      headers: { Accept: 'application/json' },
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new Error('Could not estimate this address. Check your connection and try again.')
  }

  if (!response.ok) {
    throw new Error('Could not estimate this address. Please try another point.')
  }

  const data = (await response.json()) as NominatimResponse
  const address = data.address ?? {}
  const city = first(
    address.city,
    address.town,
    address.village,
    address.municipality,
    address.county,
    address.state,
  )
  const country = first(address.country)
  const areaLabel = first(
    address.neighbourhood,
    address.suburb,
    address.quarter,
    address.city_district,
    address.borough,
    address.town,
    address.village,
    city,
  )
  const street = [first(address.road, address.pedestrian), address.house_number]
    .filter(Boolean)
    .join(' ')
  const fullAddress =
    data.display_name ??
    [street, areaLabel, city, country].filter(Boolean).join(', ')

  if (!city || !country) {
    throw new Error('No city was found at this point. Choose a point closer to a town.')
  }

  const result: EstimatedLocation = {
    lat: point.lat,
    lng: point.lng,
    address: fullAddress,
    areaLabel: areaLabel || city,
    city,
    country,
  }
  cache.set(key, result)
  return result
}

import type { Point } from './types'

const EARTH_RADIUS_M = 6_371_000
const toRad = (deg: number) => (deg * Math.PI) / 180
const toDeg = (rad: number) => (rad * 180) / Math.PI

/** Default discovery centre (Warsaw) until the account has saved coordinates. */
export const DEMO_CENTER: Point = { lat: 52.2297, lng: 21.0122 }

/** Great-circle distance in metres. */
export function haversineM(a: Point, b: Point): number {
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Point at `distanceM` metres from `origin`, travelling on `bearingDeg`. */
export function offsetPoint(origin: Point, distanceM: number, bearingDeg: number): Point {
  const d = distanceM / EARTH_RADIUS_M
  const br = toRad(bearingDeg)
  const lat1 = toRad(origin.lat)
  const lng1 = toRad(origin.lng)

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(br),
  )
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(br) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2),
    )

  return {
    lat: Number(toDeg(lat2).toFixed(6)),
    lng: Number((((toDeg(lng2) + 540) % 360) - 180).toFixed(6)),
  }
}

/** Bounding box for a radius, handy for map fitting and SQL pre-filters. */
export function boundsFor(center: Point, radiusM: number) {
  const latDelta = (radiusM / EARTH_RADIUS_M) * (180 / Math.PI)
  const lngDelta = latDelta / Math.max(0.2, Math.cos(toRad(center.lat)))
  return {
    north: center.lat + latDelta,
    south: center.lat - latDelta,
    east: center.lng + lngDelta,
    west: center.lng - lngDelta,
  }
}

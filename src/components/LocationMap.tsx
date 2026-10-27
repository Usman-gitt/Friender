import { useEffect } from 'react'
import L from 'leaflet'
import {
  Circle,
  Marker,
  MapContainer,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import clsx from 'clsx'
import type { LocationLevel, Point } from '../lib/types'

const OSM_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

const pinIcon = L.divIcon({
  className: 'friender-map-pin-wrap',
  html: '<span class="friender-map-pin"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
})

function FocusOn({
  point,
  focusKey,
  zoom,
}: {
  point: Point
  focusKey: number
  zoom: number
}) {
  const map = useMap()
  useEffect(() => {
    map.flyTo([point.lat, point.lng], zoom, { duration: 0.6 })
    // Only jump when the caller explicitly asks (for example after GPS).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey])
  return null
}

function PickHandler({ onPick }: { onPick: (point: Point) => void }) {
  useMapEvents({
    click(event) {
      onPick({ lat: event.latlng.lat, lng: event.latlng.lng })
    },
  })
  return null
}

const tileLayer = (
  <TileLayer url={OSM_URL} attribution={OSM_ATTRIBUTION} maxZoom={19} />
)

export function LocationPickerMap({
  center,
  value,
  onPick,
  focusKey = 0,
  className,
}: {
  center: Point
  value: Point | null
  onPick: (point: Point) => void
  focusKey?: number
  className?: string
}) {
  return (
    <div className={clsx('overflow-hidden rounded-2xl border border-line', className)}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={13}
        scrollWheelZoom={false}
        className="h-[240px] w-full"
      >
        {tileLayer}
        <FocusOn point={value ?? center} focusKey={focusKey} zoom={value ? 16 : 13} />
        <PickHandler onPick={onPick} />
        {value ? (
          <Marker
            position={[value.lat, value.lng]}
            icon={pinIcon}
            draggable
            eventHandlers={{
              dragend(event) {
                const next = event.target.getLatLng()
                onPick({ lat: next.lat, lng: next.lng })
              },
            }}
          />
        ) : null}
      </MapContainer>
    </div>
  )
}

export function PlanLocationMap({
  point,
  level,
  className,
}: {
  point: Point
  level: Exclude<LocationLevel, 'city'>
  className?: string
}) {
  const approximate = level === 'approximate'
  return (
    <div className={clsx('overflow-hidden rounded-2xl border border-line', className)}>
      <MapContainer
        center={[point.lat, point.lng]}
        zoom={approximate ? 14 : 16}
        scrollWheelZoom={false}
        className="h-[210px] w-full"
      >
        {tileLayer}
        {approximate ? (
          <Circle
            center={[point.lat, point.lng]}
            radius={350}
            pathOptions={{
              color: '#4A7A9E',
              weight: 1,
              fillColor: '#4A7A9E',
              fillOpacity: 0.12,
            }}
          />
        ) : null}
        <Marker position={[point.lat, point.lng]} icon={pinIcon} />
      </MapContainer>
    </div>
  )
}

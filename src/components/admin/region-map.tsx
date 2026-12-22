'use client'

import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import type { CircleMarker, Map as LeafletMap } from 'leaflet'

export interface MapPoint {
  key: string
  name: string
  latitude: number
  longitude: number
  on: boolean
}

interface Props {
  points: MapPoint[]
  /** Usado quando nenhum ponto tem posição. */
  center: [number, number] | null
  onToggle?: (key: string) => void
}

/** Mapa do OpenStreetMap com um ponto por bairro; clicar marca ou desmarca. */
export function RegionMap({ points, center, onToggle }: Props) {
  const element = useRef<HTMLDivElement>(null)
  const state = useRef<{ map: LeafletMap; markers: Map<string, CircleMarker>; area: string } | null>(null)
  const [latitude, longitude] = center ?? []
  const latest = useRef({ points, onToggle })

  useEffect(() => {
    latest.current = { points, onToggle }
    let cancelled = false
    void import('leaflet').then((L) => {
      if (cancelled || !element.current) return
      if (!state.current) {
        const map = L.map(element.current, { scrollWheelZoom: false }).setView([-14, -52], 4)
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map)
        state.current = { map, markers: new Map(), area: '' }
      }
      const { map, markers } = state.current
      const keys = new Set(points.map((p) => p.key))
      for (const [key, marker] of markers) {
        if (keys.has(key)) continue
        marker.remove()
        markers.delete(key)
      }
      for (const point of points) {
        let marker = markers.get(point.key)
        if (!marker) {
          marker = L.circleMarker([point.latitude, point.longitude], { radius: 9, weight: 3, fillOpacity: 1 })
            .bindTooltip(point.name)
            .on('click', () => latest.current.onToggle?.(point.key))
            .addTo(map)
          markers.set(point.key, marker)
        }
        // As cores vêm da marca, pelas classes.
        marker.getElement()?.setAttribute('class', `leaflet-interactive ${point.on ? 'fill-primary stroke-white' : 'fill-white stroke-brand-950/50'}`)
        if (point.on) marker.bringToFront()
      }
      if (points.length === 0 && latitude !== undefined && longitude !== undefined) map.setView([latitude, longitude], 13)
      const area = [...keys].sort().join()
      if (points.length > 0 && area !== state.current.area) {
        state.current.area = area
        map.fitBounds(L.latLngBounds(points.map((p) => [p.latitude, p.longitude])), { padding: [30, 30], maxZoom: 14 })
      }
    })
    return () => {
      cancelled = true
    }
  }, [points, latitude, longitude, onToggle])

  useEffect(
    () => () => {
      state.current?.map.remove()
      state.current = null
    },
    []
  )

  return <div ref={element} role="region" aria-label="Mapa dos bairros" className="isolate h-80 w-full overflow-hidden rounded-[28px] bg-brand-100 lg:h-[calc(100dvh-12rem)] lg:min-h-96" />
}

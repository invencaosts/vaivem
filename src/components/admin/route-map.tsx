'use client'

import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import type { LayerGroup, Map as LeafletMap } from 'leaflet'

export interface RouteStop { label: number; latitude: number; longitude: number }

/** Paradas numeradas e o caminho entre elas. No toque o mapa fica parado, para não prender a rolagem. */
export function RouteMap({ stops, origin, line }: { stops: RouteStop[]; origin: [number, number] | null; line: [number, number][] }) {
  const element = useRef<HTMLDivElement>(null)
  const state = useRef<{ map: LeafletMap; layer: LayerGroup } | null>(null)
  useEffect(() => {
    let cancelled = false
    void import('leaflet').then((L) => {
      if (cancelled || !element.current) return
      if (!state.current) {
        const map = L.map(element.current, { scrollWheelZoom: false, dragging: !L.Browser.mobile, touchZoom: false, zoomControl: !L.Browser.mobile })
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map)
        state.current = { map, layer: L.layerGroup() }
      }
      const { map, layer } = state.current
      const points = stops.map((s): [number, number] => [s.latitude, s.longitude])
      const all = origin ? [origin, ...points] : points
      if (all.length === 0) return
      map.fitBounds(L.latLngBounds(all), { padding: [32, 32], maxZoom: 16, animate: false })
      layer.clearLayers()
      const real = line.length > 1
      // As cores vêm da marca, pelas classes.
      L.polyline(real ? line : all, { weight: 5, dashArray: real ? undefined : '2 10', className: 'stroke-brand-strong', interactive: false }).addTo(layer)
      if (origin) L.circleMarker(origin, { radius: 8, weight: 4, fillOpacity: 1, className: 'fill-white stroke-brand-950', interactive: false }).addTo(layer)
      for (const stop of [...stops].reverse()) {
        L.marker([stop.latitude, stop.longitude], {
          interactive: false,
          keyboard: false,
          icon: L.divIcon({
            html: String(stop.label), iconSize: [30, 30],
            className: 'grid! place-items-center rounded-full border-2 border-white bg-primary text-sm font-extrabold text-primary-foreground shadow-md',
          }),
        }).addTo(layer)
      }
      layer.addTo(map)
    })
    return () => {
      cancelled = true
    }
  }, [stops, origin, line])
  useEffect(
    () => () => {
      state.current?.map.remove()
      state.current = null
    },
    []
  )
  return <div ref={element} role="img" aria-label={`Mapa com ${stops.length} paradas`} className="isolate h-44 w-full overflow-hidden rounded-3xl bg-brand-100 lg:h-64" />
}

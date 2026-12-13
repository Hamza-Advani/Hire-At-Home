import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { KARACHI_CENTER } from '../data/areas'
import type { AreaRef, WorkerSummary } from '../lib/types'
import { findArea } from '../lib/zones'

interface Props {
  workers: readonly WorkerSummary[]
  areas: readonly AreaRef[]
}

/** Small deterministic offset so workers in the same area do not overlap. */
function jitter(id: string): [number, number] {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0
  return [((h & 0xff) / 255 - 0.5) * 0.008, (((h >> 8) & 0xff) / 255 - 0.5) * 0.008]
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

/**
 * Leaflet + OpenStreetMap map of search results (no API key needed).
 * Loaded lazily so the map library never slows down the first page view.
 */
export default function WorkerMap({ workers, areas }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!el.current || map.current) return
    map.current = L.map(el.current, { scrollWheelZoom: false }).setView(KARACHI_CENTER, 11)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    return () => {
      // Stop any pan/zoom in flight first: removing a map mid-animation makes
      // Leaflet's transition-end handler read a deleted pane (_leaflet_pos error).
      map.current?.stop()
      map.current?.off()
      map.current?.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const group = layer.current
    if (!group || !map.current) return
    group.clearLayers()
    const points: L.LatLngExpression[] = []
    for (const w of workers) {
      const area = findArea(areas, w.areaId)
      if (!area) continue
      const [dLat, dLng] = jitter(w.id)
      const pos: L.LatLngExpression = [area.lat + dLat, area.lng + dLng]
      points.push(pos)
      const marker = L.circleMarker(pos, {
        radius: 9,
        color: '#ffffff',
        weight: 2,
        fillColor: w.isAvailable ? '#0b5394' : '#4a5568',
        fillOpacity: 0.95,
      })
      const popup = document.createElement('div')
      popup.innerHTML = `<strong>${escapeHtml(w.fullName)}</strong><br>${escapeHtml(w.headline)}<br>${escapeHtml(area.name)}<br>`
      const link = document.createElement('a')
      link.href = `/workers/${w.id}`
      link.textContent = 'View profile'
      link.addEventListener('click', (e) => {
        e.preventDefault()
        navigate(`/workers/${w.id}`)
      })
      popup.appendChild(link)
      marker.bindPopup(popup)
      marker.addTo(group)
    }
    if (points.length > 0) map.current.fitBounds(L.latLngBounds(points), { padding: [30, 30], maxZoom: 13, animate: false })
    else map.current.setView(KARACHI_CENTER, 11, { animate: false })
  }, [workers, areas, navigate])

  return (
    <div
      ref={el}
      className="worker-map"
      role="region"
      aria-label="Map of matching workers. The same workers are listed in the results."
      data-testid="worker-map"
    />
  )
}

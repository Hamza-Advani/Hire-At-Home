import type { Zone } from '../data/areas'
import type { AreaRef, ServiceRef, WorkerSummary } from './types'
import { isZone } from './zones'

export interface SearchFilters {
  zone: Zone | ''
  areaId: number | null
  serviceSlug: string
  availableOnly: boolean
  minRating: number
}

export const EMPTY_FILTERS: SearchFilters = {
  zone: '',
  areaId: null,
  serviceSlug: '',
  availableOnly: false,
  minRating: 0,
}

/** Read filters from URL search params, ignoring anything invalid. */
export function filtersFromParams(params: URLSearchParams): SearchFilters {
  const zone = params.get('zone')
  const area = Number(params.get('area'))
  const rating = Number(params.get('rating'))
  return {
    zone: isZone(zone) ? zone : '',
    areaId: Number.isInteger(area) && area > 0 ? area : null,
    serviceSlug: /^[a-z0-9-]{1,40}$/.test(params.get('service') ?? '') ? (params.get('service') as string) : '',
    availableOnly: params.get('available') === '1',
    minRating: [1, 2, 3, 4, 5].includes(rating) ? rating : 0,
  }
}

export function filtersToParams(f: SearchFilters): URLSearchParams {
  const p = new URLSearchParams()
  if (f.zone) p.set('zone', f.zone)
  if (f.areaId) p.set('area', String(f.areaId))
  if (f.serviceSlug) p.set('service', f.serviceSlug)
  if (f.availableOnly) p.set('available', '1')
  if (f.minRating) p.set('rating', String(f.minRating))
  return p
}

/** Every (area, service) pair a worker covers, main area first. */
function coverage(w: WorkerSummary): Array<{ areaId: number | null; serviceId: number | null }> {
  return [{ areaId: w.areaId, serviceId: w.serviceId }, ...w.serviceAreas]
}

/**
 * Apply search filters. A worker matches a zone/area/service when their main
 * profile or any of their extra service areas matches. Results: available
 * first, then highest rated, then most reviewed.
 */
export function filterWorkers(
  workers: readonly WorkerSummary[],
  f: SearchFilters,
  areas: readonly AreaRef[],
  services: readonly ServiceRef[],
): WorkerSummary[] {
  const serviceId = f.serviceSlug ? (services.find((s) => s.slug === f.serviceSlug)?.id ?? -1) : null
  const zoneAreaIds = f.zone ? new Set(areas.filter((a) => a.zone === f.zone).map((a) => a.id)) : null

  return workers
    .filter((w) => {
      if (f.availableOnly && !w.isAvailable) return false
      if (f.minRating && w.ratingAvg < f.minRating) return false
      return coverage(w).some(
        (c) =>
          (serviceId === null || c.serviceId === serviceId) &&
          (f.areaId === null || c.areaId === f.areaId) &&
          (zoneAreaIds === null || (c.areaId !== null && zoneAreaIds.has(c.areaId))),
      )
    })
    .sort(
      (a, b) =>
        Number(b.isAvailable) - Number(a.isAvailable) ||
        b.ratingAvg - a.ratingAvg ||
        b.ratingCount - a.ratingCount ||
        a.fullName.localeCompare(b.fullName),
    )
}

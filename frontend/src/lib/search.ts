import type { Zone } from '../data/areas'
import type { AreaRef, ServiceRef, WorkerSummary } from './types'
import { isZone } from './zones'

export interface SearchFilters {
  zone: Zone | ''
  areaId: number | null
  /** Category slugs (prototype: category checkboxes). Empty = any. */
  categories: string[]
  availableOnly: boolean
  /** 0 = any, otherwise 4 or 4.5 (older links may carry 1 to 5). */
  minRating: number
  /** 0 = any, otherwise 1, 2 or 5 years. */
  minExperience: number
  /** Availability: works on Mondays / on a weekend day. */
  monday: boolean
  weekends: boolean
  /** Free text from the search bar ("What work do you need?"). */
  query: string
  sort: SortKey
}

export const SORTS = [
  { key: 'best', label: 'Best match' },
  { key: 'rating', label: 'Highest rated' },
  { key: 'reviews', label: 'Most reviews' },
  { key: 'price', label: 'Lowest rate' },
] as const

export const RATING_OPTIONS = [4.5, 4] as const
export const EXPERIENCE_OPTIONS = [1, 2, 5] as const
const SLUG = /^[a-z0-9-]{1,40}$/
const MAX_CATEGORIES = 14
export type SortKey = (typeof SORTS)[number]['key']

/**
 * Home-page category tiles (Design Guide, section 5) and the words each one
 * stands for, so "Transport" finds drivers and "Events" finds cooks who
 * offer event help.
 */
export const CATEGORIES = [
  { key: 'home', label: 'Home', terms: ['ghar', 'house', 'home', 'clean', 'cook', 'nanny', 'child'] },
  { key: 'transport', label: 'Transport', terms: ['driver', 'drive', 'transport', 'school-run'] },
  { key: 'repairs', label: 'Repairs', terms: ['repair', 'electric', 'plumb', 'handym'] },
  { key: 'business', label: 'Business', terms: ['dukan', 'office', 'shop', 'business'] },
  { key: 'events', label: 'Events', terms: ['event', 'catering', 'party', 'guests'] },
] as const

const MAX_QUERY = 60

export const EMPTY_FILTERS: SearchFilters = {
  zone: '',
  areaId: null,
  categories: [],
  availableOnly: false,
  minRating: 0,
  minExperience: 0,
  monday: false,
  weekends: false,
  query: '',
  sort: 'best',
}

/** Read filters from URL search params, ignoring anything invalid. */
export function filtersFromParams(params: URLSearchParams): SearchFilters {
  // ?category= is the prototype's name (comma-separated); ?service= keeps older links working.
  const categories = [
    ...new Set(
      (params.get('category') ?? params.get('service') ?? '')
        .split(',')
        .map((c) => c.trim())
        .filter((c) => SLUG.test(c)),
    ),
  ].slice(0, MAX_CATEGORIES)
  const exp = Number(params.get('exp'))
  const days = (params.get('days') ?? '').split(',')
  const zone = params.get('zone')
  const area = Number(params.get('area'))
  const rating = Number(params.get('rating'))
  return {
    zone: isZone(zone) ? zone : '',
    areaId: Number.isInteger(area) && area > 0 ? area : null,
    categories,
    availableOnly: params.get('available') === '1',
    minRating: [1, 2, 3, 4, 4.5, 5].includes(rating) ? rating : 0,
    minExperience: (EXPERIENCE_OPTIONS as readonly number[]).includes(exp) ? exp : 0,
    monday: days.includes('monday'),
    weekends: days.includes('weekends'),
    query: (params.get('q') ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY),
    sort: SORTS.some((x) => x.key === params.get('sort')) ? (params.get('sort') as SortKey) : 'best',
  }
}

export function filtersToParams(f: SearchFilters): URLSearchParams {
  const p = new URLSearchParams()
  if (f.zone) p.set('zone', f.zone)
  if (f.areaId) p.set('area', String(f.areaId))
  if (f.categories.length) p.set('category', f.categories.join(','))
  if (f.availableOnly) p.set('available', '1')
  if (f.minRating) p.set('rating', String(f.minRating))
  if (f.minExperience) p.set('exp', String(f.minExperience))
  const days = [f.monday && 'monday', f.weekends && 'weekends'].filter(Boolean)
  if (days.length) p.set('days', days.join(','))
  if (f.query.trim()) p.set('q', f.query.trim())
  if (f.sort !== 'best') p.set('sort', f.sort)
  return p
}

/** Every (area, service) pair a worker covers, main area first. */
function coverage(w: WorkerSummary): Array<{ areaId: number | null; serviceId: number | null }> {
  return [{ areaId: w.areaId, serviceId: w.serviceId }, ...w.serviceAreas]
}

/** Words a query token stands for: the token itself plus category synonyms. */
function expand(token: string): string[] {
  const cat = CATEGORIES.find((c) => c.key === token || c.label.toLowerCase() === token)
  return cat ? [token, ...cat.terms] : [token]
}

/** True when every word of the query appears in the worker's text (or a synonym does). */
export function matchesQuery(
  w: WorkerSummary,
  query: string,
  areas: readonly AreaRef[],
  services: readonly ServiceRef[],
): boolean {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true
  const serviceText = coverage(w)
    .map((c) => services.find((s) => s.id === c.serviceId))
    .map((s) => (s ? `${s.name} ${s.slug} ${s.description ?? ''}` : ''))
    .join(' ')
  const areaText = coverage(w)
    .map((c) => areas.find((a) => a.id === c.areaId)?.name ?? '')
    .join(' ')
  const hay = `${w.fullName} ${w.headline} ${w.bio} ${serviceText} ${areaText}`.toLowerCase()
  return tokens.every((t) => expand(t).some((x) => hay.includes(x)))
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
  const serviceIds = f.categories.length
    ? new Set(f.categories.map((slug) => services.find((s) => s.slug === slug)?.id ?? -1))
    : null
  const zoneAreaIds = f.zone ? new Set(areas.filter((a) => a.zone === f.zone).map((a) => a.id)) : null

  return workers
    .filter((w) => {
      if (f.availableOnly && !w.isAvailable) return false
      if (f.minRating && w.ratingAvg < f.minRating) return false
      if (f.minExperience && (w.experienceYears ?? 0) < f.minExperience) return false
      // availableDays uses 0 = Sunday, 1 = Monday, 6 = Saturday.
      if (f.monday && !w.availableDays.includes(1)) return false
      if (f.weekends && !w.availableDays.some((d) => d === 0 || d === 6)) return false
      if (!matchesQuery(w, f.query, areas, services)) return false
      return coverage(w).some(
        (c) =>
          (serviceIds === null || (c.serviceId !== null && serviceIds.has(c.serviceId))) &&
          (f.areaId === null || c.areaId === f.areaId) &&
          (zoneAreaIds === null || (c.areaId !== null && zoneAreaIds.has(c.areaId))),
      )
    })
    .sort(
      (a, b) =>
        (f.sort === 'price' ? (a.hourlyRate ?? Infinity) - (b.hourlyRate ?? Infinity) || 0 : 0) ||
        (f.sort === 'rating' ? b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount : 0) ||
        (f.sort === 'reviews' ? b.ratingCount - a.ratingCount || b.ratingAvg - a.ratingAvg : 0) ||
        Number(b.isAvailable) - Number(a.isAvailable) ||
        b.ratingAvg - a.ratingAvg ||
        b.ratingCount - a.ratingCount ||
        a.fullName.localeCompare(b.fullName),
    )
}

/** "Maid" -> "maids", "Elder care" -> "elder care workers", for "12 maids in Clifton". */
export function categoryPlural(name: string, count: number): string {
  // Keep the acronym in "AC technician"; everything else reads lower-case mid-sentence.
  const lower = name.startsWith('AC ') ? `AC ${name.slice(3).toLowerCase()}` : name.toLowerCase()
  if (['skilled', 'laundry', 'elder care'].includes(lower)) return `${lower} worker${count === 1 ? '' : 's'}`
  return count === 1 ? lower : `${lower}s`
}

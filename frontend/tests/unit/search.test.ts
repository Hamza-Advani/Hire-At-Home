import { describe, expect, it } from 'vitest'
import { AREAS } from '../../src/data/areas'
import { SERVICES } from '../../src/data/services'
import { EMPTY_FILTERS, filtersFromParams, filtersToParams, filterWorkers } from '../../src/lib/search'
import type { WorkerSummary } from '../../src/lib/types'

const base: Omit<WorkerSummary, 'id' | 'fullName'> = {
  headline: 'h',
  bio: '',
  serviceId: 4,
  areaId: 6, // Clifton, Karachi South
  hourlyRate: 500,
  isAvailable: true,
  ratingAvg: 4,
  ratingCount: 3,
  isSample: true,
  serviceAreas: [],
  slug: 'w',
  experienceYears: 2,
  employmentType: 'part_time',
  skills: [],
  languages: [],
  shift: null,
  phoneVerified: false,
  employersConfirmed: 0,
  availableDays: [1, 2, 3],
}
const workers: WorkerSummary[] = [
  { ...base, id: 'a', fullName: 'Cook Clifton' },
  { ...base, id: 'b', fullName: 'Driver Korangi', serviceId: 2, areaId: 38, ratingAvg: 4.8 },
  { ...base, id: 'c', fullName: 'Busy Cook', isAvailable: false, ratingAvg: 5 },
  { ...base, id: 'd', fullName: 'Low Rated Cook', ratingAvg: 2.5 },
  // Main area Malir but also cooks in Clifton.
  { ...base, id: 'e', fullName: 'Travelling Cook', areaId: 35, serviceAreas: [{ areaId: 6, serviceId: 4 }] },
]
const ids = (list: WorkerSummary[]) => list.map((w) => w.id)

describe('search filters', () => {
  it('returns everyone with empty filters, available and best rated first', () => {
    expect(ids(filterWorkers(workers, EMPTY_FILTERS, AREAS, SERVICES))).toEqual(['b', 'a', 'e', 'd', 'c'])
  })

  it('filters by service slug', () => {
    expect(ids(filterWorkers(workers, { ...EMPTY_FILTERS, serviceSlug: 'driver' }, AREAS, SERVICES))).toEqual(['b'])
    expect(filterWorkers(workers, { ...EMPTY_FILTERS, serviceSlug: 'unknown' }, AREAS, SERVICES)).toEqual([])
  })

  it('filters by zone and area, including extra service areas', () => {
    expect(ids(filterWorkers(workers, { ...EMPTY_FILTERS, zone: 'Korangi' }, AREAS, SERVICES))).toEqual(['b'])
    const clifton = filterWorkers(workers, { ...EMPTY_FILTERS, areaId: 6 }, AREAS, SERVICES)
    expect(ids(clifton)).toContain('e')
    expect(ids(clifton)).not.toContain('b')
    expect(ids(filterWorkers(workers, { ...EMPTY_FILTERS, zone: 'Malir' }, AREAS, SERVICES))).toEqual(['e'])
  })

  it('filters by availability and minimum rating', () => {
    const r = filterWorkers(workers, { ...EMPTY_FILTERS, availableOnly: true, minRating: 4 }, AREAS, SERVICES)
    expect(ids(r)).toEqual(['b', 'a', 'e'])
  })

  it('round-trips filters through the URL and drops invalid values', () => {
    const f = { ...EMPTY_FILTERS, zone: 'Malir' as const, areaId: 35, serviceSlug: 'cook', availableOnly: true, minRating: 4 }
    expect(filtersFromParams(filtersToParams(f))).toEqual(f)
    const bad = filtersFromParams(new URLSearchParams('zone=Lahore&area=-3&rating=9&service=%3Cscript%3E'))
    expect(bad).toEqual(EMPTY_FILTERS)
  })
})

describe('search bar query and sorting', () => {
  it('matches words in name, headline, service and area, and category words', () => {
    expect(ids(filterWorkers(workers, { ...EMPTY_FILTERS, query: 'transport' }, AREAS, SERVICES))).toEqual(
      ids(filterWorkers(workers, { ...EMPTY_FILTERS, serviceSlug: 'driver' }, AREAS, SERVICES)),
    )
    expect(filterWorkers(workers, { ...EMPTY_FILTERS, query: 'zzzz-nothing' }, AREAS, SERVICES)).toEqual([])
  })

  it('round-trips query and sort through the URL and rejects unknown sorts', () => {
    const f = { ...EMPTY_FILTERS, query: 'cook clifton', sort: 'price' as const }
    expect(filtersFromParams(filtersToParams(f))).toEqual(f)
    expect(filtersFromParams(new URLSearchParams('sort=drop-table')).sort).toBe('best')
  })

  it('lowest price puts workers without a rate last', () => {
    const r = filterWorkers(workers, { ...EMPTY_FILTERS, sort: 'price' }, AREAS, SERVICES)
    const rates = r.map((w) => w.hourlyRate ?? Infinity)
    expect([...rates].sort((a, b) => a - b)).toEqual(rates)
  })
})

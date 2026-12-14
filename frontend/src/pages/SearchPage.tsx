import { X } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Alert, EmptyState, Loading, SampleNotice } from '../components/Status'
import { WorkerCard } from '../components/WorkerCard'
import { ZONES, type Zone } from '../data/areas'
import { listWorkers } from '../lib/api'
import {
  categoryPlural,
  EMPTY_FILTERS,
  EXPERIENCE_OPTIONS,
  RATING_OPTIONS,
  filtersFromParams,
  filtersToParams,
  filterWorkers,
  SORTS,
  type SearchFilters,
  type SortKey,
} from '../lib/search'
import { usePageMeta } from '../lib/seo'
import { useAsync } from '../lib/useAsync'
import { useFavourites } from '../lib/useFavourites'
import { useReferenceData } from '../lib/useReferenceData'
import { areasInZone } from '../lib/zones'

const WorkerMap = lazy(() => import('../components/WorkerMap'))

const wideScreen = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 960px)').matches

export default function SearchPage() {
  usePageMeta({
    title: 'Find home workers in Karachi',
    description:
      'Search cooks, drivers, nannies, repair workers and house help in Karachi by zone, area, service, availability and rating. See results on a list or a map.',
    path: '/search',
  })
  const [params, setParams] = useSearchParams()
  // Local state drives the controls so they update instantly; the URL mirrors
  // it (shareable links, back button). React Router applies navigations
  // asynchronously, so controlling inputs straight from the URL made the
  // checkbox snap back before the new URL arrived.
  const urlKey = params.toString()
  const [filters, setFilters] = useState(() => filtersFromParams(params))
  const [seenUrlKey, setSeenUrlKey] = useState(urlKey)
  const [writtenKey, setWrittenKey] = useState(urlKey)
  if (urlKey !== seenUrlKey) {
    setSeenUrlKey(urlKey)
    // Adopt the URL only when it changed from outside (back/forward, a link),
    // not when it is our own write arriving.
    if (urlKey !== writtenKey) setFilters(filtersFromParams(params))
  }
  const { areas, services } = useReferenceData()
  const workers = useAsync(listWorkers, [])
  const [showMap, setShowMap] = useState(wideScreen)
  // Phones see results first; the filter panel opens from a button.
  const [filtersOpen, setFiltersOpen] = useState(false)
  const favourites = useFavourites()

  const results = useMemo(
    () => filterWorkers(workers.data ?? [], filters, areas, services),
    [workers.data, filters, areas, services],
  )
  // Per-category counts for the checkboxes, with every other filter applied.
  const categoryCounts = useMemo(() => {
    const others = filterWorkers(workers.data ?? [], { ...filters, categories: [] }, areas, services)
    const m = new Map<number, number>()
    for (const w of others) if (w.serviceId) m.set(w.serviceId, (m.get(w.serviceId) ?? 0) + 1)
    return m
  }, [workers.data, filters, areas, services])
  const zoneAreas = areasInZone(areas, filters.zone)
  const areaName = filters.areaId ? areas.find((a) => a.id === filters.areaId)?.name : undefined

  // Removable chips, one per active filter (prototype screen 03).
  const chips: Array<{ label: string; clear: Partial<SearchFilters> }> = [
    ...filters.categories.map((slug) => ({
      label: services.find((x) => x.slug === slug)?.name ?? slug,
      clear: { categories: filters.categories.filter((c) => c !== slug) },
    })),
    ...(filters.zone ? [{ label: filters.zone, clear: { zone: '' as const, areaId: null } }] : []),
    ...(areaName ? [{ label: areaName, clear: { areaId: null } }] : []),
    ...(filters.minRating ? [{ label: `${filters.minRating.toFixed(1)}+ stars`, clear: { minRating: 0 } }] : []),
    ...(filters.minExperience ? [{ label: `${filters.minExperience}+ yrs`, clear: { minExperience: 0 } }] : []),
    ...(filters.monday ? [{ label: 'Monday', clear: { monday: false } }] : []),
    ...(filters.weekends ? [{ label: 'Weekends', clear: { weekends: false } }] : []),
    ...(filters.availableOnly ? [{ label: 'Available now', clear: { availableOnly: false } }] : []),
  ]
  const activeFilters = chips.length

  const single = filters.categories.length === 1 ? services.find((x) => x.slug === filters.categories[0]) : undefined
  const n = results.length
  const what = single ? categoryPlural(single.name, n) : `worker${n === 1 ? '' : 's'}`
  const where = areaName ?? filters.zone ?? ''
  const countText = `${n} ${what} ${where ? `in ${where}` : 'found'}`

  function apply(next: SearchFilters) {
    const nextParams = filtersToParams(next)
    setFilters(next)
    setWrittenKey(nextParams.toString())
    setParams(nextParams, { replace: true })
  }

  function update(patch: Partial<SearchFilters>) {
    const next = { ...filters, ...patch }
    // Changing zone clears an area that is not in the new zone.
    if (patch.zone !== undefined && next.areaId && !areasInZone(areas, next.zone).some((a) => a.id === next.areaId)) {
      next.areaId = null
    }
    apply(next)
  }

  return (
    <div className="page container">
      <h1>Find workers</h1>
      <div className="search-head">
        <div className="field">
          <label htmlFor="f-query">Search</label>
          <input
            id="f-query"
            type="search"
            maxLength={60}
            placeholder="What work do you need?"
            value={filters.query}
            onChange={(e) => update({ query: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="f-sort">Sort by</label>
          <select id="f-sort" value={filters.sort} onChange={(e) => update({ sort: e.target.value as SortKey })}>
            {SORTS.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <button
        type="button"
        className="btn btn-secondary btn-small filters-toggle"
        aria-expanded={filtersOpen}
        aria-controls="search-filters"
        onClick={() => setFiltersOpen((o) => !o)}
      >
        Filters{activeFilters ? ` (${activeFilters})` : ''}
      </button>
      <div className="search-layout">
        <form
          id="search-filters"
          hidden={!filtersOpen}
          className="card search-filters"
          aria-label="Search filters"
          onSubmit={(e) => e.preventDefault()}
          role="search"
        >
          <fieldset className="check-list">
            <legend>Category</legend>
            {services
              .filter((s) => s.isActive !== false)
              .map((s) => (
                <label key={s.id}>
                  <input
                    type="checkbox"
                    checked={filters.categories.includes(s.slug)}
                    onChange={(e) =>
                      update({
                        categories: e.target.checked
                          ? [...filters.categories, s.slug]
                          : filters.categories.filter((c) => c !== s.slug),
                      })
                    }
                  />
                  {s.name}
                  <small aria-label={`${categoryCounts.get(s.id) ?? 0} workers`}>{categoryCounts.get(s.id) ?? 0}</small>
                </label>
              ))}
          </fieldset>
          <div className="field">
            <label htmlFor="f-zone">Zone</label>
            <select id="f-zone" value={filters.zone} onChange={(e) => update({ zone: e.target.value as Zone | '' })}>
              <option value="">All zones</option>
              {ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-area">Area</label>
            <select
              id="f-area"
              value={filters.areaId ?? ''}
              onChange={(e) => update({ areaId: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">{filters.zone ? `All areas in ${filters.zone}` : 'All areas'}</option>
              {zoneAreas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="check-list">
            <legend>Rating</legend>
            <div className="seg">
              {[0, ...RATING_OPTIONS].map((r) => (
                <label key={r}>
                  <input
                    type="radio"
                    name="rating"
                    checked={filters.minRating === r}
                    onChange={() => update({ minRating: r })}
                  />
                  {r ? `${r.toFixed(1)}+` : 'Any'}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="check-list">
            <legend>Experience</legend>
            <div className="seg">
              {[0, ...EXPERIENCE_OPTIONS].map((y) => (
                <label key={y}>
                  <input
                    type="radio"
                    name="experience"
                    checked={filters.minExperience === y}
                    onChange={() => update({ minExperience: y })}
                  />
                  {y ? `${y}+ yrs` : 'Any'}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="check-list">
            <legend>Availability</legend>
            <label>
              <input type="checkbox" checked={filters.monday} onChange={(e) => update({ monday: e.target.checked })} />
              Monday
            </label>
            <label>
              <input type="checkbox" checked={filters.weekends} onChange={(e) => update({ weekends: e.target.checked })} />
              Weekends
            </label>
            <label>
              <input
                type="checkbox"
                checked={filters.availableOnly}
                onChange={(e) => update({ availableOnly: e.target.checked })}
              />
              Available now only
            </label>
          </fieldset>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => apply(EMPTY_FILTERS)}>
            Clear filters
          </button>
        </form>

        <section aria-labelledby="results-heading" className="search-results">
          <div className="results-bar">
            <h2 id="results-heading" aria-live="polite" data-testid="results-count">
              {workers.loading ? 'Searching…' : countText}
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-small"
              aria-pressed={showMap}
              onClick={() => setShowMap((s) => !s)}
            >
              {showMap ? 'Hide map' : 'Show map'}
            </button>
          </div>

          {chips.length > 0 && (
            <ul className="filter-chips" aria-label="Active filters">
              {chips.map((c) => (
                <li key={c.label} className="filter-chip">
                  {c.label}
                  <button type="button" aria-label={`Remove filter: ${c.label}`} onClick={() => update(c.clear)}>
                    <X size={14} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {favourites.error && <Alert kind="error">{favourites.error}</Alert>}

          {workers.error && (
            <Alert kind="error">
              {workers.error}{' '}
              <button type="button" className="btn btn-small" onClick={workers.reload}>
                Try again
              </button>
            </Alert>
          )}

          {showMap && !workers.loading && (
            <Suspense fallback={<Loading label="Loading map…" />}>
              <WorkerMap workers={results} areas={areas} />
            </Suspense>
          )}

          {!workers.loading && results.some((w) => w.isSample) && <SampleNotice />}
          {workers.loading ? (
            <Loading label="Loading workers…" />
          ) : results.length === 0 && !workers.error ? (
            <EmptyState title="No workers match these filters.">
              <p>Try another area, a lower rating, or clear the filters.</p>
            </EmptyState>
          ) : (
            <ul className="plain-list grid grid-2" data-testid="results-list">
              {results.map((w) => (
                <li key={w.id}>
                  <WorkerCard worker={w} areas={areas} services={services} favourites={favourites} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

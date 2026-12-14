import { lazy, Suspense, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Alert, EmptyState, Loading } from '../components/Status'
import { WorkerCard } from '../components/WorkerCard'
import { ZONES, type Zone } from '../data/areas'
import { listWorkers } from '../lib/api'
import {
  EMPTY_FILTERS,
  filtersFromParams,
  filtersToParams,
  filterWorkers,
  SORTS,
  type SearchFilters,
  type SortKey,
} from '../lib/search'
import { usePageMeta } from '../lib/seo'
import { useAsync } from '../lib/useAsync'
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
  const activeFilters =
    Number(!!filters.serviceSlug) + Number(!!filters.zone) + Number(!!filters.areaId) +
    Number(filters.availableOnly) + Number(filters.minRating > 0)

  const results = useMemo(
    () => filterWorkers(workers.data ?? [], filters, areas, services),
    [workers.data, filters, areas, services],
  )
  const zoneAreas = areasInZone(areas, filters.zone)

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
          <div className="field">
            <label htmlFor="f-service">Service</label>
            <select id="f-service" value={filters.serviceSlug} onChange={(e) => update({ serviceSlug: e.target.value })}>
              <option value="">Any service</option>
              {services.map((s) => (
                <option key={s.id} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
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
          <div className="field">
            <label htmlFor="f-rating">Minimum rating</label>
            <select
              id="f-rating"
              value={filters.minRating}
              onChange={(e) => update({ minRating: Number(e.target.value) })}
            >
              <option value={0}>Any rating</option>
              {[4, 3, 2, 1].map((r) => (
                <option key={r} value={r}>
                  {r}+ stars
                </option>
              ))}
            </select>
          </div>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={filters.availableOnly}
              onChange={(e) => update({ availableOnly: e.target.checked })}
            />
            Available now only
          </label>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => apply(EMPTY_FILTERS)}>
            Clear filters
          </button>
        </form>

        <section aria-labelledby="results-heading" className="search-results">
          <div className="results-bar">
            <h2 id="results-heading" aria-live="polite" data-testid="results-count">
              {workers.loading ? 'Searching…' : `${results.length} worker${results.length === 1 ? '' : 's'} found`}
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
                  <WorkerCard worker={w} areas={areas} services={services} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

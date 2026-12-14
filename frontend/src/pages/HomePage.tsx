import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Loading } from '../components/Status'
import { initials, WorkerCard } from '../components/WorkerCard'
import { ZONES } from '../data/areas'
import { listHiringHistory } from '../lib/account'
import { listWorkers } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatRating } from '../lib/rating'
import { CATEGORIES, EMPTY_FILTERS, filtersToParams, filterWorkers } from '../lib/search'
import { usePageMeta } from '../lib/seo'
import { useAsync } from '../lib/useAsync'
import { useReferenceData } from '../lib/useReferenceData'

/** "Your past workers" with one-tap rehire; only for signed-in employers. */
function PastWorkers({ employerId }: { employerId: string }) {
  const history = useAsync(() => listHiringHistory(employerId), [employerId])
  const workers = (history.data ?? []).slice(0, 3)
  if (history.loading || history.error || workers.length === 0) return null
  return (
    <section className="home-section" aria-labelledby="past-heading">
      <div className="section-head">
        <h2 id="past-heading">Your past workers</h2>
        <Link to="/dashboard">See all</Link>
      </div>
      <ul className="plain-list card-grid">
        {workers.map((w) => (
          <li key={w.workerId} className="card worker-card">
            <div className="worker-card-head">
              <span className="avatar" aria-hidden="true">
                {initials(w.workerName ?? 'Worker')}
              </span>
              <div className="worker-card-title">
                <h3>
                  <Link to={`/workers/${w.workerId}`}>{w.workerName ?? 'Worker'}</Link>
                </h3>
                <p className="muted small">
                  {w.serviceName ?? 'Service'} · hired {w.completedBookings} time{w.completedBookings === 1 ? '' : 's'}
                </p>
              </div>
            </div>
            <div className="worker-card-foot">
              <span className="small">{formatRating(w.ratingAvg)}★</span>
              <Link className="btn btn-accent btn-small" to={`/book/${w.workerId}`}>
                Rehire
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function TopWorkers() {
  const { areas, services } = useReferenceData()
  const workers = useAsync(listWorkers, [])
  const top = filterWorkers(workers.data ?? [], { ...EMPTY_FILTERS, sort: 'rating' }, areas, services).slice(0, 3)
  return (
    <section className="home-section" aria-labelledby="top-heading">
      <div className="section-head">
        <h2 id="top-heading">Top workers near you</h2>
        <Link to="/search?sort=rating">See all</Link>
      </div>
      {workers.loading ? (
        <Loading label="Loading workers…" />
      ) : workers.error ? (
        <p className="muted">{workers.error}</p>
      ) : top.length === 0 ? (
        <p className="muted">No workers have joined yet. Check back soon.</p>
      ) : (
        <ul className="plain-list card-grid">
          {top.map((w) => (
            <li key={w.id}>
              <WorkerCard worker={w} areas={areas} services={services} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default function HomePage() {
  usePageMeta({
    title: 'HireAtHome: Find trusted workers in Karachi',
    description:
      'Find and book cooks, drivers, nannies, repair workers and house help near you in Karachi. Search by task and area, compare ratings, and book in minutes.',
    path: '/',
  })
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [query, setQuery] = useState('')
  const [zone, setZone] = useState('')
  const [availableOnly, setAvailableOnly] = useState(false)

  function onSearch(e: FormEvent) {
    e.preventDefault()
    const params = filtersToParams({
      ...EMPTY_FILTERS,
      query: query.trim(),
      zone: zone as typeof EMPTY_FILTERS.zone,
      availableOnly,
    })
    navigate(`/search${params.size ? `?${params}` : ''}`)
  }

  return (
    <>
      <section className="hero">
        <div className="container">
          <h1>Find trusted workers, for any task</h1>
          <p className="hero-lead">
            Cooks, drivers, nannies, repair workers and house help across Karachi. See real reviews, send a request,
            and get the worker&apos;s number once they accept.
          </p>
          <form className="hero-search" onSubmit={onSearch} role="search" aria-label="Find workers">
            <div className="field hero-query">
              <label htmlFor="home-query">What work do you need?</label>
              <input
                id="home-query"
                type="search"
                value={query}
                maxLength={60}
                placeholder="e.g. driver, cook, electrician"
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="home-zone">Where?</label>
              <select id="home-zone" value={zone} onChange={(e) => setZone(e.target.value)}>
                <option value="">All of Karachi</option>
                {ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-accent">
              Search workers
            </button>
            <label className="chip-toggle">
              <input type="checkbox" checked={availableOnly} onChange={(e) => setAvailableOnly(e.target.checked)} />
              Available now
            </label>
          </form>
        </div>
      </section>

      <div className="page container stack-lg">
        <section className="home-section" aria-labelledby="cat-heading">
          <h2 id="cat-heading">Browse by category</h2>
          <ul className="plain-list category-grid">
            {CATEGORIES.map((c) => (
              <li key={c.key}>
                <Link className="category-tile" to={`/search?q=${c.key}`}>
                  {c.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {profile?.role === 'employer' && <PastWorkers employerId={profile.id} />}

        <TopWorkers />

        <section className="home-section" aria-labelledby="how-heading" id="how-it-works">
          <h2 id="how-heading">How it works</h2>
          <ol className="plain-list card-grid steps">
            <li className="card">
              <h3>1. Search</h3>
              <p className="muted">Type the work you need, pick your area, and compare ratings and prices.</p>
            </li>
            <li className="card">
              <h3>2. Request</h3>
              <p className="muted">Pick a time and add a note. The worker accepts or declines.</p>
            </li>
            <li className="card">
              <h3>3. Review</h3>
              <p className="muted">After the job, both sides leave a review, so trust is earned in both directions.</p>
            </li>
          </ol>
        </section>
      </div>
    </>
  )
}

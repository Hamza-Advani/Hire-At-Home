import { Check, Lock, MapPin, Search, ShieldCheck, Star } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Loading, SampleNotice } from '../components/Status'
import { Avatar, CategoryIcon, Stars, TrustBadges } from '../components/ui'
import { shortName } from '../lib/display'
import { listWorkers } from '../lib/api'
import { formatRating } from '../lib/rating'
import { EMPTY_FILTERS, filtersToParams, filterWorkers } from '../lib/search'
import { usePageMeta } from '../lib/seo'
import { useAsync } from '../lib/useAsync'
import { useReferenceData } from '../lib/useReferenceData'
import { areaLabel } from '../lib/zones'

const POPULAR = [
  { label: 'Part-time maid', to: '/search?category=maid' },
  { label: 'Driver today', to: '/search?category=driver&available=1' },
  { label: 'Cook', to: '/search?category=cook' },
]

const TRUST = [
  { icon: Check, title: 'Phone-verified profiles', note: 'Checked by our team' },
  { icon: ShieldCheck, title: 'Past-employer confirmation', note: 'Shown as a badge' },
  { icon: Lock, title: 'Private contact details', note: 'Unlocked after acceptance' },
  { icon: Star, title: 'Two-sided reviews', note: 'Both sides rate every job' },
]

export default function HomePage() {
  usePageMeta({
    title: 'HireAtHome: Trusted home help in Karachi',
    description:
      'Trusted home help in Karachi, booked with confidence. Find maids, drivers, cooks, nannies and skilled workers with real reviews from past employers.',
    path: '/',
  })
  const navigate = useNavigate()
  const { areas, services } = useReferenceData()
  const workers = useAsync(listWorkers, [])
  const [query, setQuery] = useState('')
  const [areaId, setAreaId] = useState('')

  const counts = useMemo(() => {
    const m = new Map<number, number>()
    for (const w of workers.data ?? []) if (w.serviceId) m.set(w.serviceId, (m.get(w.serviceId) ?? 0) + 1)
    return m
  }, [workers.data])
  const categories = services.filter((s) => s.isActive !== false).slice(0, 6)
  const top = filterWorkers(workers.data ?? [], { ...EMPTY_FILTERS, sort: 'rating' }, areas, services)
    .filter((w) => w.ratingCount > 0)
    .slice(0, 4)

  function onSearch(e: FormEvent) {
    e.preventDefault()
    const q = query.trim()
    // "Maid" typed exactly becomes the category; anything else is free text.
    const match = services.find((s) => s.name.toLowerCase() === q.toLowerCase() || s.slug === q.toLowerCase())
    const params = filtersToParams({
      ...EMPTY_FILTERS,
      categories: match ? [match.slug] : [],
      query: match ? '' : q,
      areaId: areaId ? Number(areaId) : null,
    })
    navigate(`/search${params.size ? `?${params}` : ''}`)
  }

  return (
    <>
      <section className="landing-hero">
        <div className="container">
          <div>
            <span className="hero-pill">
              <ShieldCheck size={14} aria-hidden="true" /> Reviews from past employers
            </span>
            <h1>Trusted home help in Karachi, booked with confidence.</h1>
            <p className="lead">Maids, drivers, cooks and skilled workers — with real reviews.</p>
            <form className="quick-search" onSubmit={onSearch} role="search" aria-label="Find workers">
              <div className="input-icon">
                <Search size={16} aria-hidden="true" />
                <label htmlFor="home-query" className="visually-hidden">
                  What do you need?
                </label>
                <input
                  id="home-query"
                  type="search"
                  value={query}
                  maxLength={60}
                  placeholder="What do you need? e.g. Maid"
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <div className="input-icon divider">
                <MapPin size={16} aria-hidden="true" />
                <label htmlFor="home-area" className="visually-hidden">
                  Area
                </label>
                <select id="home-area" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
                  <option value="">All of Karachi</option>
                  {[...areas]
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </div>
              <button type="submit" className="btn">
                Search
              </button>
            </form>
            <p className="popular">
              Popular:
              {POPULAR.map((p) => (
                <Link key={p.label} to={p.to}>
                  {p.label}
                </Link>
              ))}
            </p>
          </div>

          <aside className="card trust-panel" aria-labelledby="trust-heading">
            <h2 id="trust-heading" className="eyebrow">
              Why families trust us
            </h2>
            <ul>
              {TRUST.map(({ icon: Icon, title, note }) => (
                <li key={title}>
                  <span className="icon-tile">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{title}</strong>
                    <small>{note}</small>
                  </span>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </section>

      <div className="page container stack-lg">
        <section aria-labelledby="cat-heading">
          <div className="section-row">
            <h2 id="cat-heading">Browse by category</h2>
            <Link to="/search">View all →</Link>
          </div>
          <ul className="category-grid-p">
            {categories.map((c) => (
              <li key={c.id}>
                <Link className="card category-card" to={`/search?category=${c.slug}`}>
                  <span className="icon-tile">
                    <CategoryIcon iconKey={c.iconKey} />
                  </span>
                  <span>
                    <strong>{c.name}</strong>
                    <small data-testid="category-count">
                      {workers.loading ? '…' : `${counts.get(c.id) ?? 0} workers`}
                    </small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="top-heading">
          <div className="section-row">
            <h2 id="top-heading">Top-rated near you</h2>
            <Link to="/search?sort=rating">See more →</Link>
          </div>
          {top.some((w) => w.isSample) && <SampleNotice />}
          {workers.loading ? (
            <Loading label="Loading workers…" />
          ) : workers.error ? (
            <p className="muted">{workers.error}</p>
          ) : top.length === 0 ? (
            <p className="muted">No reviewed workers yet. Check back soon.</p>
          ) : (
            <ul className="top-grid">
              {top.map((w) => {
                const service = services.find((s) => s.id === w.serviceId)
                return (
                  <li key={w.id}>
                    <Link className="card top-card" to={`/workers/${w.slug}`} data-testid="top-worker">
                      <span className="who">
                        <Avatar name={w.fullName} />
                        <span>
                          <strong>{shortName(w.fullName)}</strong>
                          <small>
                            {service?.name ?? 'Worker'} · {areaLabel(areas, w.areaId).split(',')[0]}
                          </small>
                        </span>
                      </span>
                      <span className="rating-line">
                        <Stars value={w.ratingAvg} />
                        <span>
                          <b>{formatRating(w.ratingAvg)}</b> ({w.ratingCount})
                        </span>
                      </span>
                      <TrustBadges phoneVerified={w.phoneVerified} employersConfirmed={w.employersConfirmed} compact />
                      {w.isSample && <span className="badge-trust badge-neutral">Sample profile</span>}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}

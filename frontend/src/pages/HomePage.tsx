import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ZONES } from '../data/areas'
import { SERVICES } from '../data/services'
import { usePageMeta } from '../lib/seo'

export default function HomePage() {
  usePageMeta({
    title: 'HireAtHome: Book trusted home workers in Karachi',
    description:
      'Find and book cooks, drivers, nannies, repair workers and house help near you in Karachi. Search by zone and area, compare ratings, and book in minutes.',
    path: '/',
  })
  const navigate = useNavigate()
  const [service, setService] = useState('')
  const [zone, setZone] = useState('')

  function onSearch(e: FormEvent) {
    e.preventDefault()
    const params = new URLSearchParams()
    if (service) params.set('service', service)
    if (zone) params.set('zone', zone)
    navigate(`/search${params.size ? `?${params}` : ''}`)
  }

  return (
    <>
      <section className="hero">
        <div className="container">
          <h1>Trusted home workers across Karachi</h1>
          <p className="hero-lead">
            Book a cook, driver, nanny, repair worker or house help in your area. See ratings from real employers, and
            get the worker&apos;s number once they accept.
          </p>
          <form className="hero-search card" onSubmit={onSearch} aria-label="Quick search">
            <div className="field">
              <label htmlFor="home-service">I need</label>
              <select id="home-service" value={service} onChange={(e) => setService(e.target.value)}>
                <option value="">Any service</option>
                {SERVICES.map((s) => (
                  <option key={s.id} value={s.slug}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="home-zone">In</label>
              <select id="home-zone" value={zone} onChange={(e) => setZone(e.target.value)}>
                <option value="">All of Karachi</option>
                {ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn">
              Search workers
            </button>
          </form>
        </div>
      </section>

      <section className="page" aria-labelledby="services-heading">
        <div className="container stack">
          <h2 id="services-heading">Services</h2>
          <ul className="grid grid-2 grid-3 plain-list">
            {SERVICES.map((s) => (
              <li key={s.id} className="card">
                <h3>
                  <Link to={`/search?service=${s.slug}`}>{s.name}</Link>
                </h3>
                <p className="muted">{s.description}</p>
              </li>
            ))}
          </ul>

          <h2>How it works</h2>
          <ol className="grid grid-3 steps">
            <li className="card">
              <h3>1. Search your area</h3>
              <p className="muted">Filter by zone, area, service, availability and rating, on a list or a map.</p>
            </li>
            <li className="card">
              <h3>2. Request a booking</h3>
              <p className="muted">Pick a time and add a note. The worker accepts or declines.</p>
            </li>
            <li className="card">
              <h3>3. Connect and review</h3>
              <p className="muted">
                Once accepted you see the worker&apos;s phone. After the job, both sides leave a review.
              </p>
            </li>
          </ol>

          <div className="card help-card">
            <h2>Need help choosing?</h2>
            <p>Browse workers who are available now, or tell us about a problem and our team will help.</p>
            <div className="btn-row">
              <Link className="btn" to="/search?available=1">Available now</Link>
              <Link className="btn btn-secondary" to="/complaints">Get help</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

import { Flag, Heart, Lock } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { MonthCalendar } from '../components/MonthCalendar'
import { ReportReviewButton } from '../components/ReportReviewButton'
import { Alert, EmptyState, Loading, SampleBadge } from '../components/Status'
import { Avatar, Stars, TrustBadges } from '../components/ui'
import { AvailabilityBadge } from '../components/WorkerCard'
import { reportWorker } from '../lib/account'
import { getWorker } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatTime, groupByDay } from '../lib/availability'
import { MASKED_PHONE } from '../lib/calendar'
import { friendlyError } from '../lib/errors'
import { usePageMeta } from '../lib/seo'
import type { WorkerDetail } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useFavourites } from '../lib/useFavourites'
import { useReferenceData } from '../lib/useReferenceData'
import { findArea } from '../lib/zones'

const EMPLOYMENT: Record<string, string> = { part_time: 'Part-time', full_time: 'Full-time' }

function RatingSummary({ worker }: { worker: WorkerDetail }) {
  const total = worker.ratingCount
  const tags = Object.entries(worker.tagCounts).sort((a, b) => b[1] - a[1])
  return (
    <div className="card panel-pad">
      <div className="rating-summary">
        <div>
          <div className="rating-big">{total ? worker.ratingAvg.toFixed(1) : '–'}</div>
          {total > 0 && <Stars value={worker.ratingAvg} size={16} />}
          <p className="small muted">
            {total} review{total === 1 ? '' : 's'}
          </p>
        </div>
        <ul className="rating-bars" aria-label="Ratings by stars">
          {([5, 4, 3, 2, 1] as const).map((star) => {
            const n = worker.ratingBreakdown[star] ?? 0
            const pct = total ? Math.round((n / total) * 100) : 0
            return (
              <li key={star} aria-label={`${star} stars: ${n} review${n === 1 ? '' : 's'}`}>
                <span aria-hidden="true">{star}★</span>
                <span className="bar" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </span>
                <span aria-hidden="true">{n}</span>
              </li>
            )
          })}
        </ul>
      </div>
      {tags.length > 0 && (
        <ul className="tag-counts" aria-label="What employers mention">
          {tags.map(([tag, n]) => (
            <li key={tag}>
              {tag} · {n}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ReportProfile({ workerId }: { workerId: string }) {
  const { session } = useAuth()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  if (!session)
    return (
      <Link className="btn btn-secondary btn-small" to="/signin" state={{ from: location.pathname }}>
        <Flag size={14} aria-hidden="true" /> Sign in to report this profile
      </Link>
    )
  if (msg?.kind === 'success') return <Alert kind="success">{msg.text}</Alert>

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (reason.trim().length < 10) {
      setMsg({ kind: 'error', text: 'Please describe the problem in at least 10 characters.' })
      return
    }
    setBusy(true)
    try {
      await reportWorker(workerId, reason)
      setMsg({ kind: 'success', text: 'Thank you. Our team will review this profile.' })
    } catch (err) {
      setMsg({ kind: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  return open ? (
    <form className="report-box" onSubmit={submit} aria-label="Report this profile">
      <label htmlFor="report-reason">What is wrong with this profile?</label>
      <textarea
        id="report-reason"
        rows={3}
        maxLength={2000}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        aria-describedby={msg ? 'report-msg' : undefined}
      />
      {msg && (
        <span id="report-msg" className="error">
          {msg.text}
        </span>
      )}
      <div className="btn-row">
        <button type="submit" className="btn btn-decline btn-small" disabled={busy}>
          {busy ? 'Sending…' : 'Send report'}
        </button>
        <button type="button" className="btn btn-secondary btn-small" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  ) : (
    <button type="button" className="btn btn-secondary btn-small" onClick={() => setOpen(true)}>
      <Flag size={14} aria-hidden="true" /> Report this profile
    </button>
  )
}

export default function WorkerProfilePage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const { areas, services } = useReferenceData()
  const { data: worker, error, loading, reload } = useAsync(() => getWorker(id), [id])
  const favourites = useFavourites()

  const service = services.find((s) => s.id === worker?.serviceId)
  const area = findArea(areas, worker?.areaId)
  usePageMeta({
    title: worker ? `${worker.fullName}, ${service?.name ?? 'worker'} in ${area?.name ?? 'Karachi'}` : 'Worker profile',
    description: worker
      ? `${worker.headline}. ${service?.name ?? 'Home worker'} in ${area?.name ?? 'Karachi'}. See availability and reviews, and book on HireAtHome.`
      : 'Worker profile on HireAtHome, Karachi.',
    path: `/workers/${worker?.slug || id}`,
  })

  if (loading)
    return (
      <div className="page container">
        <Loading label="Loading profile…" />
      </div>
    )
  if (error)
    return (
      <div className="page container">
        <Alert kind="error">
          {error}{' '}
          <button type="button" className="btn btn-small" onClick={reload}>
            Try again
          </button>
        </Alert>
      </div>
    )
  if (!worker)
    return (
      <div className="page container">
        <h1>Worker not found</h1>
        <p>This profile does not exist or has been removed.</p>
        <Link className="btn" to="/search">
          Back to search
        </Link>
      </div>
    )

  const days = groupByDay(worker.availability)
  const extraAreas = worker.serviceAreas
    .map((sa) => ({ area: findArea(areas, sa.areaId), service: services.find((s) => s.id === sa.serviceId) }))
    .filter((x) => x.area)
  const saved = favourites.has(worker.id)

  return (
    <div className="page container stack">
      <p>
        <Link to="/search">← Back to search</Link>
      </p>
      {worker.isSample && (
        <Alert kind="warning">This is a sample profile for demonstration. It will be removed before real users join.</Alert>
      )}
      <div className="profile-p">
        <div className="stack">
          <section className="card profile-header" aria-labelledby="worker-name">
            <Avatar name={worker.fullName} size="lg" />
            <div>
              <h1 id="worker-name">{worker.fullName}</h1>
              <p className="muted">
                {service?.name ?? 'General help'} · {area ? `${area.name}, ${area.zone}` : 'Karachi'}
              </p>
              <div className="badge-row">
                {worker.isSample && <SampleBadge />}
                <TrustBadges phoneVerified={worker.phoneVerified} employersConfirmed={worker.employersConfirmed} />
                <AvailabilityBadge available={worker.isAvailable} />
              </div>
              <p className="profile-stats">
                {worker.ratingCount > 0 && (
                  <span>
                    <b>{worker.ratingAvg.toFixed(1)}</b> ★ ({worker.ratingCount} reviews)
                  </span>
                )}
                <span>
                  <b>{worker.jobsDone}</b> jobs done
                </span>
                {worker.experienceYears > 0 && (
                  <span>
                    <b>{worker.experienceYears}</b> yrs experience
                  </span>
                )}
              </p>
            </div>
          </section>

          <section className="card panel-pad" aria-labelledby="about-heading">
            <h2 id="about-heading" className="panel-title">
              About
            </h2>
            <p className="profile-headline">{worker.headline}</p>
            {worker.bio && <p>{worker.bio}</p>}
            {worker.skills.length > 0 && (
              <>
                <h3 className="eyebrow">Skills</h3>
                <ul className="skill-chips">
                  {worker.skills.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </>
            )}
            <h3 className="eyebrow gap-top">Details</h3>
            <dl className="detail-list">
              <div>
                <dt>Experience</dt>
                <dd>{worker.experienceYears ? `${worker.experienceYears} years` : 'Not given'}</dd>
              </div>
              <div>
                <dt>Type</dt>
                <dd>{worker.employmentType ? EMPLOYMENT[worker.employmentType] : 'Not given'}</dd>
              </div>
              <div>
                <dt>Shift</dt>
                <dd>{worker.shift ?? 'Flexible'}</dd>
              </div>
              <div>
                <dt>Languages</dt>
                <dd>{worker.languages.length ? worker.languages.join(', ') : 'Not given'}</dd>
              </div>
              <div>
                <dt>Area</dt>
                <dd>{area?.name ?? 'Not set'}</dd>
              </div>
              <div>
                <dt>Hourly rate</dt>
                <dd>{worker.hourlyRate != null ? `Rs ${worker.hourlyRate.toLocaleString('en-PK')}` : 'Ask worker'}</dd>
              </div>
            </dl>
            {extraAreas.length > 0 && (
              <p className="small gap-top">
                <strong>Also works in:</strong>{' '}
                {extraAreas.map((x) => `${x.area!.name}${x.service ? ` (${x.service.name})` : ''}`).join(', ')}
              </p>
            )}
          </section>

          <section className="card panel-pad" aria-labelledby="availability-heading">
            <h2 id="availability-heading" className="panel-title">
              Availability
            </h2>
            <MonthCalendar workerId={worker.id} workDays={worker.availableDays} />
            <h3 className="eyebrow gap-top">Weekly availability</h3>
            <table>
              <caption className="visually-hidden">Days and hours this worker usually works</caption>
              <tbody>
                {days.map((d) => (
                  <tr key={d.day}>
                    <th scope="row">{d.name}</th>
                    <td>
                      {d.windows.length === 0 ? (
                        <span className="muted">Off</span>
                      ) : (
                        d.windows.map((w) => `${formatTime(w.startTime)} to ${formatTime(w.endTime)}`).join(', ')
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="stack reviews" aria-labelledby="reviews-heading">
            <h2 id="reviews-heading">Reviews ({worker.reviews.length})</h2>
            {worker.reviews.length === 0 ? (
              <EmptyState title="No reviews yet.">
                <p>Reviews appear after completed bookings.</p>
              </EmptyState>
            ) : (
              <>
                <RatingSummary worker={worker} />
                <ul className="plain-list stack">
                  {worker.reviews.map((r) => (
                    <li key={r.id} className="card review-item">
                      <header>
                        <Stars value={r.rating} />
                        <strong>{r.reviewerName ?? 'Employer'}</strong>
                        {/* Reviews can only be left after a completed booking. */}
                        <span className="badge-trust badge-employer">Confirmed employer</span>
                        {r.isSample && <span className="badge-trust badge-neutral">Sample review</span>}
                      </header>
                      {r.tags.length > 0 && (
                        <div className="tags">
                          {r.tags.map((t) => (
                            <span key={t}>{t}</span>
                          ))}
                        </div>
                      )}
                      {r.comment && <p className="review-comment">“{r.comment}”</p>}
                      <p className="small muted">
                        {new Date(r.createdAt).toLocaleDateString('en-PK', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </p>
                      <ReportReviewButton reviewId={r.id} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>

        <aside className="card book-panel" aria-label="Book this worker">
          {worker.hourlyRate != null && (
            <p className="rate">
              Rs {worker.hourlyRate.toLocaleString('en-PK')} <span className="small muted">/ hour</span>
            </p>
          )}
          <div>
            <p className="eyebrow">Contact</p>
            <p className="phone-mask" role="img" aria-label="Phone number hidden">
              <span aria-hidden="true">{MASKED_PHONE}</span>
              <Lock size={16} aria-hidden="true" />
            </p>
            <p className="small muted" data-testid="phone-notice">
              Shown only after the worker accepts your request.
            </p>
          </div>
          {worker.isAvailable ? (
            <Link className="btn" to={`/book/${worker.id}`}>
              Send booking request
            </Link>
          ) : (
            <span className="btn" aria-disabled="true">
              Not taking bookings
            </span>
          )}
          {favourites.enabled ? (
            <button
              type="button"
              className="btn btn-secondary"
              aria-pressed={saved}
              onClick={() => void favourites.toggle(worker.id)}
            >
              <Heart size={16} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
              {saved ? 'Saved to favourites' : 'Save to favourites'}
            </button>
          ) : (
            !favourites.signedIn && (
              <Link className="btn btn-secondary" to="/signin" state={{ from: location.pathname }}>
                <Heart size={16} aria-hidden="true" /> Save to favourites
              </Link>
            )
          )}
          {favourites.error && <Alert kind="error">{favourites.error}</Alert>}
          <ReportProfile workerId={worker.id} />
        </aside>
      </div>
    </div>
  )
}

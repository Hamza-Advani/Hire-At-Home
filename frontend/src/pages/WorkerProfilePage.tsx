import { Link, useParams } from 'react-router'
import { StarRating } from '../components/StarRating'
import { Alert, EmptyState, Loading, SampleBadge } from '../components/Status'
import { WhatsAppButton } from '../components/WhatsAppButton'
import { AvailabilityBadge } from '../components/WorkerCard'
import { getWorker } from '../lib/api'
import { formatTime, groupByDay } from '../lib/availability'
import { usePageMeta } from '../lib/seo'
import { useAsync } from '../lib/useAsync'
import { useReferenceData } from '../lib/useReferenceData'
import { findArea } from '../lib/zones'

export default function WorkerProfilePage() {
  const { id = '' } = useParams()
  const { areas, services } = useReferenceData()
  const { data: worker, error, loading, reload } = useAsync(() => getWorker(id), [id])

  const service = services.find((s) => s.id === worker?.serviceId)
  const area = findArea(areas, worker?.areaId)
  usePageMeta({
    title: worker ? `${worker.fullName}, ${service?.name ?? 'worker'} in ${area?.name ?? 'Karachi'}` : 'Worker profile',
    description: worker
      ? `${worker.headline}. ${service?.name ?? 'Home worker'} in ${area?.name ?? 'Karachi'}. See availability and reviews, and book on HireAtHome.`
      : 'Worker profile on HireAtHome, Karachi.',
    path: `/workers/${id}`,
  })

  if (loading) return <div className="page container"><Loading label="Loading profile…" /></div>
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

  return (
    <div className="page container">
      <p>
        <Link to="/search">← Back to search</Link>
      </p>
      <div className="profile-layout">
        <section className="card stack" aria-labelledby="worker-name">
          <div className="worker-card-head">
            <h1 id="worker-name">{worker.fullName}</h1>
            {worker.isSample && <SampleBadge />}
          </div>
          {worker.isSample && (
            <Alert kind="warning">This is a sample profile for demonstration. It will be removed before real users join.</Alert>
          )}
          <p className="profile-headline">{worker.headline}</p>
          <dl className="facts">
            <div>
              <dt>Service</dt>
              <dd>{service?.name ?? 'General help'}</dd>
            </div>
            <div>
              <dt>City</dt>
              <dd>Karachi</dd>
            </div>
            <div>
              <dt>Zone</dt>
              <dd>{area?.zone ?? 'Not set'}</dd>
            </div>
            <div>
              <dt>Area</dt>
              <dd>{area?.name ?? 'Not set'}</dd>
            </div>
            <div>
              <dt>Hourly rate</dt>
              <dd>{worker.hourlyRate != null ? `Rs ${worker.hourlyRate.toLocaleString('en-PK')}` : 'Ask worker'}</dd>
            </div>
            <div>
              <dt>Rating</dt>
              <dd>
                <StarRating avg={worker.ratingAvg} count={worker.ratingCount} />
              </dd>
            </div>
            <div>
              <dt>Availability</dt>
              <dd>
                <AvailabilityBadge available={worker.isAvailable} />
              </dd>
            </div>
          </dl>
          {worker.bio && <p>{worker.bio}</p>}
          {extraAreas.length > 0 && (
            <p className="small">
              <strong>Also works in:</strong>{' '}
              {extraAreas.map((x) => `${x.area!.name}${x.service ? ` (${x.service.name})` : ''}`).join(', ')}
            </p>
          )}
          <p className="small muted" data-testid="phone-notice">
            For privacy, phone numbers are never shown on profiles. You will see this worker&apos;s number after they
            accept your booking.
          </p>
          <div className="btn-row">
            {worker.isAvailable ? (
              <Link className="btn" to={`/book/${worker.id}`}>
                Request a booking
              </Link>
            ) : (
              <span className="btn" aria-disabled="true">
                Not taking bookings
              </span>
            )}
            <WhatsAppButton
              label="Ask on WhatsApp"
              message={`Assalam o Alaikum, I have a question about ${worker.fullName} on HireAtHome.`}
            />
          </div>
        </section>

        <aside className="stack">
          <section className="card" aria-labelledby="availability-heading">
            <h2 id="availability-heading">Weekly availability</h2>
            <table>
              <caption className="visually-hidden">Days and hours this worker usually works</caption>
              <tbody>
                {days.map((d) => (
                  <tr key={d.day}>
                    <th scope="row">{d.name}</th>
                    <td>
                      {d.windows.length === 0
                        ? <span className="muted">Off</span>
                        : d.windows.map((w) => `${formatTime(w.startTime)} to ${formatTime(w.endTime)}`).join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </aside>
      </div>

      <section className="stack reviews" aria-labelledby="reviews-heading">
        <h2 id="reviews-heading">Reviews ({worker.reviews.length})</h2>
        {worker.reviews.length === 0 ? (
          <EmptyState title="No reviews yet.">
            <p>Reviews appear after completed bookings.</p>
          </EmptyState>
        ) : (
          <ul className="plain-list stack">
            {worker.reviews.map((r) => (
              <li key={r.id} className="card">
                <StarRating avg={r.rating} count={1} />
                {r.comment && <p className="review-comment">“{r.comment}”</p>}
                <p className="small muted">
                  {r.reviewerName ?? 'Verified employer'} ·{' '}
                  {new Date(r.createdAt).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' })}
                  {r.isSample && ' · Sample review'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

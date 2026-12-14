import { Link } from 'react-router'
import type { AreaRef, ServiceRef, WorkerSummary } from '../lib/types'
import { areaLabel } from '../lib/zones'
import { StarRating } from './StarRating'
import { SampleBadge } from './Status'

interface Props {
  worker: WorkerSummary
  areas: readonly AreaRef[]
  services: readonly ServiceRef[]
}

export function AvailabilityBadge({ available }: { available: boolean }) {
  return available ? (
    <span className="pill pill-teal badge-available">Available now</span>
  ) : (
    <span className="pill pill-mist badge-unavailable">Not taking bookings</span>
  )
}

/** Two-letter initials for the avatar circle (no photos are stored). */
export function initials(name: string): string {
  const parts = name.trim().split(/s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

/**
 * Worker card anatomy from the Design Guide (section 6): avatar, name, role,
 * at most three pills, rating line, one action. Only real data is shown: no
 * trust score or reference counts are invented.
 */
export function WorkerCard({ worker, areas, services }: Props) {
  const service = services.find((s) => s.id === worker.serviceId)
  return (
    <article className="card worker-card" data-testid="worker-card">
      <div className="worker-card-head">
        <span className="avatar" aria-hidden="true">
          {initials(worker.fullName)}
        </span>
        <div className="worker-card-title">
          <h3>
            <Link to={`/workers/${worker.id}`}>{worker.fullName}</Link>
          </h3>
          <p className="muted small" data-testid="worker-meta">
            <span data-testid="worker-service">{service?.name ?? 'General help'}</span> ·{' '}
            <span data-testid="worker-area">{areaLabel(areas, worker.areaId)}</span>
          </p>
        </div>
        {worker.isSample && <SampleBadge />}
      </div>
      <p className="worker-card-headline">{worker.headline}</p>
      <div className="worker-card-pills">
        <AvailabilityBadge available={worker.isAvailable} />
        {worker.ratingCount >= 5 && worker.ratingAvg >= 4.5 && <span className="pill pill-amber">Top rated</span>}
        {worker.hourlyRate != null && (
          <span className="pill pill-mist">Rs {worker.hourlyRate.toLocaleString('en-PK')}/hour</span>
        )}
      </div>
      <div className="worker-card-foot">
        <StarRating avg={worker.ratingAvg} count={worker.ratingCount} />
        <Link className="btn btn-secondary btn-small" to={`/workers/${worker.id}`} aria-label={`View profile of ${worker.fullName}`}>
          View profile
        </Link>
      </div>
    </article>
  )
}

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
    <span className="badge badge-available">Available</span>
  ) : (
    <span className="badge badge-unavailable">Not taking bookings</span>
  )
}

export function WorkerCard({ worker, areas, services }: Props) {
  const service = services.find((s) => s.id === worker.serviceId)
  return (
    <article className="card worker-card" data-testid="worker-card">
      <div className="worker-card-head">
        <h3>
          <Link to={`/workers/${worker.id}`}>{worker.fullName}</Link>
        </h3>
        {worker.isSample && <SampleBadge />}
      </div>
      <p className="worker-card-headline">{worker.headline}</p>
      <p className="muted small" data-testid="worker-meta">
        <span data-testid="worker-service">{service?.name ?? 'General help'}</span> ·{' '}
        <span data-testid="worker-area">{areaLabel(areas, worker.areaId)}</span>
      </p>
      <div className="worker-card-foot">
        <StarRating avg={worker.ratingAvg} count={worker.ratingCount} />
        <AvailabilityBadge available={worker.isAvailable} />
        {worker.hourlyRate != null && <span className="small">Rs {worker.hourlyRate.toLocaleString('en-PK')}/hour</span>}
      </div>
    </article>
  )
}

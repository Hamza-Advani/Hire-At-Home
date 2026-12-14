import { Heart } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { initials } from '../lib/display'
import type { AreaRef, ServiceRef, WorkerSummary } from '../lib/types'
import type { Favourites } from '../lib/useFavourites'
import { areaLabel } from '../lib/zones'
import { SampleBadge } from './Status'
import { Stars, TrustBadges } from './ui'

interface Props {
  worker: WorkerSummary
  areas: readonly AreaRef[]
  services: readonly ServiceRef[]
  favourites?: Favourites
}

export function AvailabilityBadge({ available }: { available: boolean }) {
  return available ? (
    <span className="pill pill-teal badge-available">Available now</span>
  ) : (
    <span className="pill pill-mist badge-unavailable">Not taking bookings</span>
  )
}

/** Monday-first week, as on the prototype card. availableDays uses 0 = Sunday. */
const WEEK = [
  { day: 1, letter: 'M', name: 'Monday' },
  { day: 2, letter: 'T', name: 'Tuesday' },
  { day: 3, letter: 'W', name: 'Wednesday' },
  { day: 4, letter: 'T', name: 'Thursday' },
  { day: 5, letter: 'F', name: 'Friday' },
  { day: 6, letter: 'S', name: 'Saturday' },
  { day: 0, letter: 'S', name: 'Sunday' },
]

export function DayChips({ days }: { days: readonly number[] }) {
  const free = WEEK.filter((d) => days.includes(d.day)).map((d) => d.name)
  return (
    <span className="day-chips" role="img" aria-label={free.length ? `Works ${free.join(', ')}` : 'No working days set'}>
      {WEEK.map((d) => (
        <span key={d.day} className={days.includes(d.day) ? 'on' : undefined} aria-hidden="true">
          {d.letter}
        </span>
      ))}
    </span>
  )
}

/**
 * Worker card (prototype screen 03): avatar, name, category and area, checked
 * badges, rating, experience, rate, working days, save and view. No phone
 * numbers here; contact unlocks only inside an accepted booking.
 */
export function WorkerCard({ worker, areas, services, favourites }: Props) {
  const navigate = useNavigate()
  const service = services.find((s) => s.id === worker.serviceId)
  const href = `/workers/${worker.slug || worker.id}`
  const saved = favourites?.has(worker.id) ?? false
  // Households save; signed-out visitors are asked to sign in; workers and admins see no heart.
  const showHeart = favourites && (favourites.enabled || !favourites.signedIn)
  return (
    <article className="card worker-card" data-testid="worker-card">
      <div className="worker-card-head">
        <span className="avatar" aria-hidden="true">
          {initials(worker.fullName)}
        </span>
        <div className="worker-card-title">
          <h3>
            <Link to={href}>{worker.fullName}</Link>
          </h3>
          <p className="muted small" data-testid="worker-meta">
            <span data-testid="worker-service">{service?.name ?? 'General help'}</span> ·{' '}
            <span data-testid="worker-area">{areaLabel(areas, worker.areaId)}</span>
          </p>
        </div>
        {showHeart && (
          <button
            type="button"
            className={`heart${saved ? ' saved' : ''}`}
            aria-pressed={saved}
            aria-label={saved ? `Remove ${worker.fullName} from favourites` : `Save ${worker.fullName} to favourites`}
            onClick={() =>
              favourites.enabled ? void favourites.toggle(worker.id) : navigate('/signin', { state: { from: href } })
            }
          >
            <Heart size={18} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="badge-row">
        {worker.isSample && <SampleBadge />}
        <TrustBadges phoneVerified={worker.phoneVerified} employersConfirmed={worker.employersConfirmed} />
      </div>
      <p className="worker-card-headline">{worker.headline}</p>
      <div className="rating-line">
        {worker.ratingCount > 0 ? (
          <span className="rating-inline">
            <Stars value={worker.ratingAvg} />
            <b>{worker.ratingAvg.toFixed(1)}</b>
            <span className="muted">({worker.ratingCount} reviews)</span>
          </span>
        ) : (
          <span className="muted small">No reviews yet</span>
        )}
      </div>
      <div className="worker-card-pills">
        <AvailabilityBadge available={worker.isAvailable} />
        {worker.experienceYears > 0 && (
          <span className="pill pill-mist">
            {worker.experienceYears} yr{worker.experienceYears === 1 ? '' : 's'} exp
          </span>
        )}
        {worker.hourlyRate != null && (
          <span className="pill pill-mist">Rs {worker.hourlyRate.toLocaleString('en-PK')}/hour</span>
        )}
      </div>
      <div className="worker-card-foot">
        <DayChips days={worker.availableDays} />
        <Link className="btn btn-secondary btn-small" to={href} aria-label={`View profile of ${worker.fullName}`}>
          View profile
        </Link>
      </div>
    </article>
  )
}

import { CalendarPlus, MessageSquare, Phone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { getContactPhone, getHouseholdRating, updateBookingStatus } from '../../lib/account'
import { MASKED_PHONE } from '../../lib/calendar'
import { formatWhen, shortName } from '../../lib/display'
import { friendlyError } from '../../lib/errors'
import { bookingIcs, icsHref } from '../../lib/ics'
import { canShowWorkerPhone, formatPakPhone, telHref } from '../../lib/phone'
import { HOUSEHOLD_TAGS, WORKER_TAGS, type AreaRef, type Booking, type BookingStatus, type ServiceRef } from '../../lib/types'
import { findArea } from '../../lib/zones'
import { BookingTimeline } from '../BookingTimeline'
import { Alert, SampleBadge } from '../Status'
import { StatusChip } from '../ui'
import { ReviewForm } from './ReviewForm'

interface Props {
  booking: Booking
  viewer: 'employer' | 'worker' | 'admin'
  areas: readonly AreaRef[]
  services: readonly ServiceRef[]
  reviewed: boolean
  onChanged: () => void
  /** Open the review form straight away (the "Review" action in the bookings table). */
  startReviewing?: boolean
}

/** Status chip for admin tables (kept for AdminBookings). */
export function StatusBadge({ status }: { status: BookingStatus }) {
  return <StatusChip status={status} />
}

/** Workers see how a household rates with other workers before accepting. */
function HouseholdRating({ employerId }: { employerId: string }) {
  const [rating, setRating] = useState<{ avg: number; count: number } | null>(null)
  useEffect(() => {
    let cancelled = false
    getHouseholdRating(employerId)
      .then((r) => !cancelled && setRating(r))
      .catch(() => undefined) // Optional extra; the request still shows without it.
    return () => {
      cancelled = true
    }
  }, [employerId])
  if (!rating) return null
  return (
    <p className="small" data-testid="household-rating">
      {rating.count > 0
        ? `Household rating: ${rating.avg.toFixed(1)}★ from ${rating.count} worker${rating.count === 1 ? '' : 's'}`
        : 'Household rating: no reviews from workers yet'}
    </p>
  )
}

export function BookingCard({ booking, viewer, areas, services, reviewed, onChanged, startReviewing = false }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [phone, setPhone] = useState<string | null | undefined>(undefined)
  const [reviewing, setReviewing] = useState(startReviewing && booking.status === 'completed' && !reviewed)
  const isEmployer = viewer === 'employer'
  const otherName = isEmployer ? booking.workerName : booking.employerName
  const service = services.find((s) => s.id === booking.serviceId)
  const area = findArea(areas, booking.areaId)
  const workerHref = `/workers/${booking.workerSlug || booking.workerId}`

  async function change(status: BookingStatus, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return
    setBusy(true)
    setError(null)
    try {
      await updateBookingStatus(booking.id, status)
      onChanged()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  async function revealPhone() {
    setBusy(true)
    setError(null)
    try {
      setPhone(await getContactPhone(booking.id))
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  const phoneAllowed = canShowWorkerPhone(booking.status, isEmployer)
  const ics =
    booking.status === 'accepted' && booking.scheduledFor
      ? bookingIcs({
          bookingId: booking.id,
          startsAt: booking.scheduledFor,
          durationHours: booking.durationHours,
          title: `${service?.name ?? 'Booking'}: ${shortName(otherName ?? (isEmployer ? 'Worker' : 'Household'))} (HireAtHome)`,
          location: area ? `${area.name}, Karachi` : 'Karachi',
        })
      : null

  return (
    <article className="card booking-card" data-testid="booking-card">
      <div className="worker-card-head">
        <h3>{isEmployer ? <Link to={workerHref}>{otherName ?? 'Worker'}</Link> : (otherName ?? 'Household')}</h3>
        <span className="btn-row">
          {booking.isSample && <SampleBadge />}
          <StatusChip status={booking.status === 'completed' && reviewed ? 'reviewed' : booking.status} />
        </span>
      </div>
      <p className="small muted">
        {formatWhen(booking.scheduledFor)} · {booking.durationHours} hours · {service?.name ?? 'Service'} ·{' '}
        {area ? `${area.name}, ${area.zone}` : 'Karachi'}
      </p>
      {booking.notes && <p className="small">“{booking.notes}”</p>}
      {viewer === 'worker' && booking.status === 'requested' && <HouseholdRating employerId={booking.employerId} />}

      <BookingTimeline status={booking.status} reviewed={reviewed} />

      {isEmployer && (
        <div className="contact-box">
          <p className="eyebrow">Worker contact</p>
          {phoneAllowed && phone ? (
            <>
              <p className="phone-mask unlocked">{formatPakPhone(phone)}</p>
              <div className="btn-row">
                <a className="btn btn-small" href={telHref(phone)}>
                  <Phone size={14} aria-hidden="true" /> Call
                </a>
                <a className="btn btn-small btn-secondary" href={telHref(phone).replace('tel:', 'sms:')}>
                  <MessageSquare size={14} aria-hidden="true" /> Message
                </a>
              </div>
            </>
          ) : phoneAllowed && phone === undefined ? (
            <button type="button" className="btn btn-small btn-secondary" onClick={revealPhone} disabled={busy}>
              Show number
            </button>
          ) : phoneAllowed ? (
            <p className="small muted">The worker has not added a number yet.</p>
          ) : (
            <>
              <p className="phone-mask" role="img" aria-label="Phone number hidden">
                <span aria-hidden="true">{MASKED_PHONE}</span>
              </p>
              <p className="small muted">
                {booking.status === 'requested'
                  ? 'Shown only after the worker accepts your request.'
                  : 'Numbers are shown only while a booking is accepted.'}
              </p>
            </>
          )}
        </div>
      )}
      {viewer === 'worker' && booking.status === 'accepted' && (
        <p className="small muted">The household can now see your number and will contact you.</p>
      )}
      {ics && (
        <p>
          <a className="btn btn-small btn-secondary" href={icsHref(ics)} download={`hireathome-${booking.id.slice(0, 8)}.ics`}>
            <CalendarPlus size={14} aria-hidden="true" /> Add to calendar (reminder the evening before)
          </a>
        </p>
      )}

      {error && <Alert kind="error">{error}</Alert>}

      <div className="btn-row">
        {viewer === 'worker' && booking.status === 'requested' && (
          <>
            <button type="button" className="btn btn-small" disabled={busy} onClick={() => change('accepted')}>
              Accept
            </button>
            <button
              type="button"
              className="btn btn-small btn-decline"
              disabled={busy}
              onClick={() => change('declined', 'Decline this booking request?')}
            >
              Decline
            </button>
          </>
        )}
        {isEmployer && booking.status === 'requested' && (
          <button
            type="button"
            className="btn btn-small btn-decline"
            disabled={busy}
            onClick={() => change('cancelled', 'Cancel this booking request?')}
          >
            Cancel request
          </button>
        )}
        {viewer !== 'admin' && booking.status === 'accepted' && (
          <button
            type="button"
            className="btn btn-small btn-secondary"
            disabled={busy}
            onClick={() => change('completed', 'Mark this job as completed?')}
          >
            Mark completed
          </button>
        )}
        {viewer !== 'admin' && booking.status === 'completed' && !reviewed && !reviewing && (
          <button type="button" className="btn btn-small" onClick={() => setReviewing(true)}>
            Review {isEmployer ? 'worker' : 'household'}
          </button>
        )}
        {booking.status === 'completed' && reviewed && <span className="small muted">You reviewed this booking.</span>}
        {isEmployer && booking.status !== 'requested' && booking.status !== 'accepted' && (
          <Link className="btn btn-small btn-secondary" to={`/book/${booking.workerId}`}>
            Book again
          </Link>
        )}
      </div>

      {reviewing && (
        <ReviewForm
          bookingId={booking.id}
          subject={isEmployer ? 'the worker' : 'the household'}
          tagOptions={isEmployer ? WORKER_TAGS : HOUSEHOLD_TAGS}
          onDone={() => {
            setReviewing(false)
            onChanged()
          }}
        />
      )}
    </article>
  )
}

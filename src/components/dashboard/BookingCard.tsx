import { useState } from 'react'
import { Link } from 'react-router'
import { getContactPhone, updateBookingStatus } from '../../lib/account'
import { friendlyError } from '../../lib/errors'
import { canShowWorkerPhone, formatPakPhone, phoneDisplay, telHref } from '../../lib/phone'
import type { AreaRef, Booking, BookingStatus, ServiceRef } from '../../lib/types'
import { findArea } from '../../lib/zones'
import { Alert, SampleBadge } from '../Status'
import { ReviewForm } from './ReviewForm'

interface Props {
  booking: Booking
  viewer: 'employer' | 'worker' | 'admin'
  areas: readonly AreaRef[]
  services: readonly ServiceRef[]
  reviewed: boolean
  onChanged: () => void
}

const STATUS_LABEL: Record<BookingStatus, string> = {
  requested: 'Requested',
  accepted: 'Accepted',
  declined: 'Declined',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export function StatusBadge({ status }: { status: BookingStatus }) {
  return <span className={`badge badge-status-${status}`}>{STATUS_LABEL[status]}</span>
}

function formatWhen(iso: string | null): string {
  if (!iso) return 'Time not set'
  return new Date(iso).toLocaleString('en-PK', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

export function BookingCard({ booking, viewer, areas, services, reviewed, onChanged }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [phone, setPhone] = useState<string | null | undefined>(undefined)
  const [reviewing, setReviewing] = useState(false)
  const isEmployer = viewer === 'employer'
  const otherName = isEmployer ? booking.workerName : booking.employerName
  const service = services.find((s) => s.id === booking.serviceId)
  const area = findArea(areas, booking.areaId)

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

  const showPhoneSlot = isEmployer
  const phoneAllowed = canShowWorkerPhone(booking.status, isEmployer)

  return (
    <article className="card booking-card" data-testid="booking-card">
      <div className="worker-card-head">
        <h3>
          {isEmployer ? (
            <Link to={`/workers/${booking.workerId}`}>{otherName ?? 'Worker'}</Link>
          ) : (
            (otherName ?? 'Employer')
          )}
        </h3>
        <span className="btn-row">
          {booking.isSample && <SampleBadge />}
          <StatusBadge status={booking.status} />
        </span>
      </div>
      <p className="small muted">
        {formatWhen(booking.scheduledFor)} · {service?.name ?? 'Service'} · {area ? `${area.name}, ${area.zone}` : 'Karachi'}
      </p>
      {booking.notes && <p className="small">“{booking.notes}”</p>}

      {showPhoneSlot && (
        <p className="small">
          <strong>Worker phone: </strong>
          {phoneAllowed && phone ? (
            <a href={telHref(phone)}>{formatPakPhone(phone)}</a>
          ) : phoneAllowed && phone === undefined ? (
            <button type="button" className="link-button" onClick={revealPhone} disabled={busy}>
              Show number
            </button>
          ) : (
            phoneDisplay(booking.status, isEmployer, phone)
          )}
        </p>
      )}

      {error && <Alert kind="error">{error}</Alert>}

      <div className="btn-row">
        {viewer === 'worker' && booking.status === 'requested' && (
          <>
            <button type="button" className="btn btn-small" disabled={busy} onClick={() => change('accepted')}>
              Accept
            </button>
            <button type="button" className="btn btn-small btn-secondary" disabled={busy} onClick={() => change('declined', 'Decline this booking request?')}>
              Decline
            </button>
          </>
        )}
        {isEmployer && booking.status === 'requested' && (
          <button type="button" className="btn btn-small btn-danger" disabled={busy} onClick={() => change('cancelled', 'Cancel this booking request?')}>
            Cancel request
          </button>
        )}
        {viewer !== 'admin' && booking.status === 'accepted' && (
          <button type="button" className="btn btn-small btn-secondary" disabled={busy} onClick={() => change('completed', 'Mark this job as completed?')}>
            Mark completed
          </button>
        )}
        {viewer !== 'admin' && booking.status === 'completed' && !reviewed && !reviewing && (
          <button type="button" className="btn btn-small" onClick={() => setReviewing(true)}>
            Review {isEmployer ? 'worker' : 'employer'}
          </button>
        )}
        {booking.status === 'completed' && reviewed && <span className="small muted">You reviewed this booking.</span>}
        {isEmployer && (booking.status === 'completed' || booking.status === 'declined' || booking.status === 'cancelled') && (
          <Link className="btn btn-small btn-secondary" to={`/book/${booking.workerId}`}>
            Book again
          </Link>
        )}
      </div>

      {reviewing && (
        <ReviewForm
          bookingId={booking.id}
          subject={isEmployer ? 'the worker' : 'the employer'}
          onDone={() => {
            setReviewing(false)
            onChanged()
          }}
        />
      )}
    </article>
  )
}

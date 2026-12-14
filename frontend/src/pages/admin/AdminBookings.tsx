import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { StatusBadge } from '../../components/dashboard/BookingCard'
import { listAllBookings, updateBookingStatus } from '../../lib/account'
import { friendlyError } from '../../lib/errors'
import { BOOKING_STATUSES, type BookingStatus } from '../../lib/types'
import { useAsync } from '../../lib/useAsync'
import { ErrorPanel, fmtDate, fmtDateTime, Notice, SkeletonRows } from './shared'

const STATUS_LABEL: Record<BookingStatus, string> = {
  requested: 'Waiting',
  accepted: 'Accepted',
  declined: 'Declined',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export default function AdminBookings() {
  const [params, setParams] = useSearchParams()
  const status = (BOOKING_STATUSES as readonly string[]).includes(params.get('status') ?? '') ? (params.get('status') as BookingStatus) : ''
  const onlyId = params.get('id')
  const { data, loading, error, reload } = useAsync(listAllBookings, [])
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  async function cancel(id: string) {
    if (!window.confirm('Cancel this booking request? Both parties will see it as cancelled.')) return
    setBusy(id)
    try {
      await updateBookingStatus(id, 'cancelled')
      setMsg({ kind: 'success', text: 'Booking cancelled and logged.' })
      reload()
    } catch (err) {
      setMsg({ kind: 'error', text: friendlyError(err) })
    } finally {
      setBusy(null)
    }
  }

  const rows = (data ?? []).filter((b) => (!status || b.status === status) && (!onlyId || b.id === onlyId))

  return (
    <div className="stack-lg">
      <h1>Bookings</h1>
      <div className="filter-row">
        <div className="field">
          <label htmlFor="b-status">Status</label>
          <select
            id="b-status"
            value={status}
            onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}
          >
            <option value="">All statuses</option>
            {BOOKING_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        {onlyId && (
          <button type="button" className="btn btn-secondary btn-small" onClick={() => setParams({})}>
            Show all bookings
          </button>
        )}
      </div>
      <Notice message={msg} />
      {loading && <SkeletonRows rows={4} />}
      {error && <ErrorPanel message={error} onRetry={reload} />}
      {data && rows.length === 0 && (
        <div className="empty-state">
          <p className="empty-title">No bookings here</p>
          <p className="muted">Bookings appear as soon as employers send requests.</p>
        </div>
      )}
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <caption className="visually-hidden">Bookings</caption>
            <thead>
              <tr>
                <th scope="col">Created</th>
                <th scope="col">Employer</th>
                <th scope="col">Worker</th>
                <th scope="col">Scheduled</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id}>
                  <td>{fmtDate(b.createdAt)}</td>
                  <td>{b.employerName ?? b.employerId.slice(0, 8)}</td>
                  <td>{b.workerName ?? b.workerId.slice(0, 8)}</td>
                  <td>{b.scheduledFor ? fmtDateTime(b.scheduledFor) : '-'}</td>
                  <td>
                    <StatusBadge status={b.status} />
                  </td>
                  <td>
                    {b.status === 'requested' && (
                      <button type="button" className="btn btn-small btn-danger-outline" disabled={busy === b.id} onClick={() => cancel(b.id)}>
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

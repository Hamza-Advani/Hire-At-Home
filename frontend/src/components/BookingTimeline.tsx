import { Check, X } from 'lucide-react'
import type { BookingStatus } from '../lib/types'

const STEPS = [
  { key: 'requested', label: 'Requested', note: 'Sent to the worker' },
  { key: 'accepted', label: 'Accepted', note: 'Numbers are shared' },
  { key: 'completed', label: 'Completed', note: 'The job is done' },
  { key: 'reviewed', label: 'Reviewed', note: 'Both sides rate' },
] as const

/**
 * Booking lifecycle (prototype screen 05): Requested → Accepted → Completed →
 * Reviewed. Declined and cancelled bookings stop after the request.
 */
export function BookingTimeline({ status, reviewed = false }: { status: BookingStatus; reviewed?: boolean }) {
  const stopped = status === 'declined' || status === 'cancelled'
  const reached = stopped
    ? 0
    : reviewed
      ? 3
      : ({ requested: 0, accepted: 1, completed: 2 } as Record<string, number>)[status] ?? 0
  return (
    <ol className="timeline" aria-label="Booking progress">
      {STEPS.map((s, i) => {
        const done = i <= reached && !(stopped && i > 0)
        const current = i === reached && !stopped
        return (
          <li
            key={s.key}
            className={`${done ? 'done' : ''}${current ? ' current' : ''}`}
            aria-current={current ? 'step' : undefined}
          >
            <span className="dot" aria-hidden="true">
              {done ? <Check size={12} /> : null}
            </span>
            <span>
              <strong>{s.label}</strong>
              <small>{s.note}</small>
            </span>
          </li>
        )
      })}
      {stopped && (
        <li className="stopped">
          <span className="dot" aria-hidden="true">
            <X size={12} />
          </span>
          <span>
            <strong>{status === 'declined' ? 'Declined' : 'Cancelled'}</strong>
            <small>No numbers were shared</small>
          </span>
        </li>
      )}
    </ol>
  )
}

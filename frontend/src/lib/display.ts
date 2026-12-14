/** Text helpers for showing people and bookings (no React). */
import type { BookingStatus } from './types'

/** Two-letter initials ("Rubina Bano (Sample)" -> "RB"). */
export function initials(name: string): string {
  const parts = name
    .replace(/\(.*\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

/** "Rubina Bano (Sample)" -> "Rubina B." (how the prototype shows people). */
export function shortName(name: string): string {
  const parts = name
    .replace(/\s*\(.*\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length < 2) return parts[0] ?? name
  return `${parts[0]} ${parts[parts.length - 1][0]}.`
}

/** Display status for a booking. "Reviewed" applies to completed bookings you have reviewed. */
export type DisplayStatus = BookingStatus | 'reviewed'

export const STATUS_TEXT: Record<DisplayStatus, string> = {
  requested: 'Pending',
  accepted: 'Accepted',
  completed: 'Completed',
  declined: 'Declined',
  cancelled: 'Cancelled',
  reviewed: 'Reviewed',
}

/** "Tue, 15 Dec, 9:00 am" in Karachi time. */
export function formatWhen(iso: string | null): string {
  if (!iso) return 'Time not set'
  return new Date(iso).toLocaleString('en-PK', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Karachi',
  })
}

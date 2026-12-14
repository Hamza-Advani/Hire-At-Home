/**
 * Open booking slots for one day (prototype screen 05, step 1). Times are
 * Karachi local (UTC+5, no daylight saving). Pure, so it is unit-tested.
 */
import type { BusySlot } from './api'
import type { AvailabilityWindow } from './types'

export interface Slot {
  /** "09:00" */
  label: string
  /** ISO instant with the Karachi offset, sent to the server. */
  iso: string
  disabled: boolean
  reason?: 'booked' | 'past'
}

export const DURATIONS = [2, 3, 4, 6, 8] as const
const HOUR = 3600 * 1000
/** Requests need at least this much notice so the worker can answer. */
export const MIN_NOTICE_HOURS = 2

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const pad = (n: number) => String(n).padStart(2, '0')

/** Weekday (0 = Sunday) of a YYYY-MM-DD date. */
export function weekdayOf(dateKey: string): number {
  return new Date(`${dateKey}T00:00:00Z`).getUTCDay()
}

/** Next `count` Karachi dates starting today, as YYYY-MM-DD. */
export function nextDates(today: string, count: number): string[] {
  const start = Date.parse(`${today}T00:00:00Z`)
  return Array.from({ length: count }, (_, i) => new Date(start + i * 24 * HOUR).toISOString().slice(0, 10))
}

/**
 * Hourly start times inside the worker's windows for that weekday, where the
 * whole job fits in the window. A slot is disabled when it overlaps an
 * accepted booking or starts too soon.
 */
export function daySlots(
  dateKey: string,
  windows: readonly AvailabilityWindow[],
  busy: readonly BusySlot[],
  durationHours: number,
  now: Date,
): Slot[] {
  const weekday = weekdayOf(dateKey)
  const starts = new Set<number>()
  for (const w of windows.filter((x) => x.day === weekday)) {
    const from = Math.ceil(toMinutes(w.startTime) / 60) * 60
    for (let m = from; m + durationHours * 60 <= toMinutes(w.endTime); m += 60) starts.add(m)
  }
  const earliest = now.getTime() + MIN_NOTICE_HOURS * HOUR
  return [...starts]
    .sort((a, b) => a - b)
    .map((m) => {
      const label = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
      const iso = `${dateKey}T${label}:00+05:00`
      const start = Date.parse(iso)
      const end = start + durationHours * HOUR
      const clash = busy.some((b) => {
        const bs = Date.parse(b.startsAt)
        return start < bs + b.durationHours * HOUR && bs < end
      })
      if (clash) return { label, iso, disabled: true, reason: 'booked' as const }
      if (start < earliest) return { label, iso, disabled: true, reason: 'past' as const }
      return { label, iso, disabled: false }
    })
}

/** "09:00" -> "9:00 am" */
export function slotLabel(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2))
  return `${h % 12 === 0 ? 12 : h % 12}:${hhmm.slice(3, 5)} ${h < 12 ? 'am' : 'pm'}`
}

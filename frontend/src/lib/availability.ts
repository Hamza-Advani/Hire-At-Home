import type { AvailabilityWindow } from './types'

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

/** Display order for Pakistan: week starts on Monday. */
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

export function isValidTime(t: string): boolean {
  return TIME_RE.test(t)
}

/** "13:30" -> "1:30 pm", "00:00" -> "12:00 am". */
export function formatTime(t: string): string {
  const m = TIME_RE.exec(t.slice(0, 5))
  if (!m) return t
  const h = Number(m[1])
  const suffix = h < 12 ? 'am' : 'pm'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${m[2]} ${suffix}`
}

/** Windows grouped per day (Monday first), each day sorted by start time. */
export function groupByDay(windows: readonly AvailabilityWindow[]) {
  return DAY_ORDER.map((day) => ({
    day,
    name: DAY_NAMES[day],
    windows: windows.filter((w) => w.day === day).sort((a, b) => a.startTime.localeCompare(b.startTime)),
  }))
}

/**
 * Validate a worker's weekly schedule. Returns an error message, or null when
 * valid: correct times, end after start, and no overlaps on the same day.
 */
export function validateAvailability(windows: readonly AvailabilityWindow[]): string | null {
  for (const w of windows) {
    if (!Number.isInteger(w.day) || w.day < 0 || w.day > 6) return 'Choose a valid day.'
    if (!isValidTime(w.startTime) || !isValidTime(w.endTime)) return 'Enter times as HH:MM.'
    if (w.endTime <= w.startTime) return `${DAY_NAMES[w.day]}: end time must be after start time.`
  }
  for (const g of groupByDay(windows)) {
    for (let i = 1; i < g.windows.length; i++) {
      if (g.windows[i].startTime < g.windows[i - 1].endTime) return `${g.name}: time slots overlap.`
    }
  }
  if (windows.length > 21) return 'Add at most 21 time slots.'
  return null
}

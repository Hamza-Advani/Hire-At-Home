/**
 * Month calendar for a worker profile (prototype screen 04): every day is
 * Free, Booked or Off. Pure functions so they can be unit-tested.
 */

export type DayState = 'free' | 'booked' | 'off' | 'past'

export interface CalendarCell {
  /** YYYY-MM-DD */
  key: string
  date: number
  /** 0 = Sunday */
  weekday: number
  state: DayState
}

const pad = (n: number) => String(n).padStart(2, '0')
export const dateKey = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`

/** Today's date in Karachi as YYYY-MM-DD, whatever the browser's time zone. */
export function karachiToday(now = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' })
}

/** The Karachi date (YYYY-MM-DD) of an instant. */
export function karachiDateOf(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' })
}

/**
 * Weeks (Monday first) for one month. `null` pads the first and last week.
 * A day is past before today, booked if an accepted booking starts on it,
 * off if the worker does not work that weekday, otherwise free.
 */
export function monthGrid(
  year: number,
  month: number,
  workDays: readonly number[],
  bookedKeys: ReadonlySet<string>,
  today: string,
): Array<Array<CalendarCell | null>> {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay()
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const lead = (first + 6) % 7 // Monday-first offset
  const cells: Array<CalendarCell | null> = Array.from({ length: lead }, () => null)
  for (let d = 1; d <= days; d++) {
    const key = dateKey(year, month, d)
    const weekday = (first + d - 1) % 7
    const state: DayState =
      key < today ? 'past' : bookedKeys.has(key) ? 'booked' : workDays.includes(weekday) ? 'free' : 'off'
    cells.push({ key, date: d, weekday, state })
  }
  while (cells.length % 7) cells.push(null)
  const weeks: Array<Array<CalendarCell | null>> = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/** "03•• ••• ••••": the shape of a Pakistani mobile number, nothing more. */
export const MASKED_PHONE = '03•• ••• ••••'

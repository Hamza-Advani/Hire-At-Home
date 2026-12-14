import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { getBusySlots } from '../lib/api'
import { karachiDateOf, karachiToday, monthGrid, type DayState } from '../lib/calendar'
import { useAsync } from '../lib/useAsync'

const LABEL: Record<DayState, string> = { free: 'Free', booked: 'Booked', off: 'Off', past: 'Past' }
const MONTHS_AHEAD = 2

/** Month view with Free / Booked / Off days and previous/next buttons (prototype screen 04). */
export function MonthCalendar({ workerId, workDays }: { workerId: string; workDays: readonly number[] }) {
  const today = karachiToday()
  const [ty, tm] = today.split('-').map(Number)
  const [offset, setOffset] = useState(0)
  const year = ty + Math.floor((tm - 1 + offset) / 12)
  const month = (tm - 1 + offset) % 12

  // Midnight Karachi (UTC+5) on the 1st, for 32 days.
  const busy = useAsync(
    () => getBusySlots(workerId, new Date(Date.UTC(year, month, 1, -5)), 32),
    [workerId, year, month],
  )
  const booked = new Set((busy.data ?? []).map((b) => karachiDateOf(b.startsAt)))
  const weeks = monthGrid(year, month, workDays, booked, today)
  const title = new Date(Date.UTC(year, month, 1)).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

  return (
    <div className="month-cal">
      <div className="month-cal-head">
        <button
          type="button"
          className="btn btn-secondary btn-small btn-icon"
          aria-label="Previous month"
          disabled={offset === 0}
          onClick={() => setOffset((o) => o - 1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <strong aria-live="polite" data-testid="calendar-month">
          {title}
        </strong>
        <button
          type="button"
          className="btn btn-secondary btn-small btn-icon"
          aria-label="Next month"
          disabled={offset === MONTHS_AHEAD}
          onClick={() => setOffset((o) => o + 1)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
      <table>
        <caption className="visually-hidden">{title}: free, booked and off days</caption>
        <thead>
          <tr>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <th key={d} scope="col" abbr={d}>
                {d[0]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((w, i) => (
            <tr key={i}>
              {w.map((c, j) =>
                c ? (
                  <td key={c.key} className={`cal-${c.state}`} data-state={c.state}>
                    <span aria-hidden="true">{c.date}</span>
                    <span className="visually-hidden">
                      {c.date}: {LABEL[c.state]}
                    </span>
                  </td>
                ) : (
                  <td key={`pad-${j}`} />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="cal-legend small">
        <span className="cal-free">Free</span>
        <span className="cal-booked">Booked</span>
        <span className="cal-off">Off</span>
      </p>
      {busy.error && <p className="small muted">Booked days could not be loaded; free days may already be taken.</p>}
    </div>
  )
}

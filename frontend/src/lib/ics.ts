/**
 * "Add to calendar" file for an accepted booking, with an alarm at 6 pm
 * Karachi time the evening before (the prototype's reminder). The app sends
 * no messages itself; the user's own calendar raises the reminder.
 */
const HOUR = 3600 * 1000

/** 20261215T040000Z */
function utcStamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

/** Escape text for an iCalendar property value. */
function esc(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`)
}

export function bookingIcs(opts: {
  bookingId: string
  startsAt: string
  durationHours: number
  title: string
  location: string
  now?: Date
}): string {
  const start = Date.parse(opts.startsAt)
  const end = start + opts.durationHours * HOUR
  // 18:00 Karachi (13:00 UTC) on the day before the job.
  const dayBefore = new Date(start + 5 * HOUR - 24 * HOUR).toISOString().slice(0, 10)
  const reminder = Date.parse(`${dayBefore}T13:00:00Z`)
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HireAtHome//Bookings//EN',
    'BEGIN:VEVENT',
    `UID:${opts.bookingId}@hireathome`,
    `DTSTAMP:${utcStamp((opts.now ?? new Date()).getTime())}`,
    `DTSTART:${utcStamp(start)}`,
    `DTEND:${utcStamp(end)}`,
    `SUMMARY:${esc(opts.title)}`,
    `LOCATION:${esc(opts.location)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(`Tomorrow: ${opts.title}`)}`,
    `TRIGGER;VALUE=DATE-TIME:${utcStamp(reminder)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

export function icsHref(ics: string): string {
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`
}

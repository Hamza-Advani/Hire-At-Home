import { describe, expect, it } from 'vitest'
import { bookingIcs, icsHref } from '../../src/lib/ics'

describe('calendar file', () => {
  const ics = bookingIcs({
    bookingId: 'b1',
    startsAt: '2026-12-16T09:00:00+05:00',
    durationHours: 3,
    title: 'Cook: Rubina B., HireAtHome',
    location: 'Clifton, Karachi',
    now: new Date('2026-12-14T10:00:00Z'),
  })

  it('uses UTC times for the job', () => {
    expect(ics).toContain('DTSTART:20261216T040000Z')
    expect(ics).toContain('DTEND:20261216T070000Z')
  })

  it('reminds at 6 pm Karachi the evening before', () => {
    expect(ics).toContain('TRIGGER;VALUE=DATE-TIME:20261215T130000Z')
  })

  it('escapes commas and uses CRLF line endings', () => {
    expect(ics).toContain('SUMMARY:Cook: Rubina B.\\, HireAtHome')
    expect(ics).toContain('LOCATION:Clifton\\, Karachi')
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR')
    expect(icsHref(ics).startsWith('data:text/calendar')).toBe(true)
  })
})

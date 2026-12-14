import { describe, expect, it } from 'vitest'
import { daySlots, nextDates, slotLabel, weekdayOf } from '../../src/lib/slots'

// 2026-12-15 is a Tuesday.
const windows = [{ id: 'w', day: 2, startTime: '09:00', endTime: '17:00' }]
const earlyMorning = new Date('2026-12-15T00:00:00+05:00')

describe('booking slots', () => {
  it('offers hourly starts where the whole job fits the window', () => {
    const slots = daySlots('2026-12-15', windows, [], 4, earlyMorning)
    expect(slots.map((s) => s.label)).toEqual(['09:00', '10:00', '11:00', '12:00', '13:00'])
    expect(slots[0].iso).toBe('2026-12-15T09:00:00+05:00')
    expect(slots.every((s) => !s.disabled)).toBe(true)
  })

  it('has no slots on days the worker is off', () => {
    expect(daySlots('2026-12-16', windows, [], 4, earlyMorning)).toEqual([])
  })

  it('disables slots that overlap an accepted booking', () => {
    const busy = [{ startsAt: '2026-12-15T07:00:00Z', durationHours: 2 }] // 12:00 to 14:00 Karachi
    const slots = daySlots('2026-12-15', windows, busy, 3, earlyMorning)
    const booked = slots.filter((s) => s.reason === 'booked').map((s) => s.label)
    // 10:00-13:00 and 11:00-14:00 overlap; 09:00-12:00 ends as it starts.
    expect(booked).toEqual(['10:00', '11:00', '12:00', '13:00'])
    expect(slots.find((s) => s.label === '09:00')?.disabled).toBe(false)
    expect(slots.find((s) => s.label === '14:00')?.disabled).toBe(false)
  })

  it('disables slots with less than two hours notice', () => {
    const slots = daySlots('2026-12-15', windows, [], 2, new Date('2026-12-15T09:30:00+05:00'))
    expect(slots.filter((s) => s.reason === 'past').map((s) => s.label)).toEqual(['09:00', '10:00', '11:00'])
  })

  it('lists dates and weekdays and formats times', () => {
    expect(nextDates('2026-12-30', 3)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01'])
    expect(weekdayOf('2026-12-14')).toBe(1)
    expect(slotLabel('09:00')).toBe('9:00 am')
    expect(slotLabel('12:00')).toBe('12:00 pm')
    expect(slotLabel('18:30')).toBe('6:30 pm')
  })
})

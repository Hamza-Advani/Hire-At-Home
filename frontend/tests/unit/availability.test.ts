import { describe, expect, it } from 'vitest'
import { formatTime, groupByDay, isValidTime, validateAvailability } from '../../src/lib/availability'

describe('availability helpers', () => {
  it('formats 24-hour times as 12-hour', () => {
    expect(formatTime('00:00')).toBe('12:00 am')
    expect(formatTime('09:05')).toBe('9:05 am')
    expect(formatTime('12:00')).toBe('12:00 pm')
    expect(formatTime('17:30:00')).toBe('5:30 pm')
  })

  it('checks time format', () => {
    expect(isValidTime('23:59')).toBe(true)
    expect(isValidTime('24:00')).toBe(false)
    expect(isValidTime('9:00')).toBe(false)
  })

  it('groups by day with Monday first', () => {
    const g = groupByDay([
      { day: 0, startTime: '10:00', endTime: '12:00' },
      { day: 1, startTime: '14:00', endTime: '16:00' },
      { day: 1, startTime: '08:00', endTime: '10:00' },
    ])
    expect(g[0].name).toBe('Monday')
    expect(g[0].windows.map((w) => w.startTime)).toEqual(['08:00', '14:00'])
    expect(g[6].name).toBe('Sunday')
  })

  it('validates schedules', () => {
    expect(validateAvailability([{ day: 1, startTime: '09:00', endTime: '17:00' }])).toBeNull()
    expect(validateAvailability([{ day: 1, startTime: '17:00', endTime: '09:00' }])).toMatch(/after start/)
    expect(
      validateAvailability([
        { day: 2, startTime: '09:00', endTime: '13:00' },
        { day: 2, startTime: '12:00', endTime: '15:00' },
      ]),
    ).toMatch(/overlap/)
    expect(validateAvailability([{ day: 7, startTime: '09:00', endTime: '10:00' }])).toMatch(/valid day/)
    expect(validateAvailability([{ day: 1, startTime: '9am', endTime: '10:00' }])).toMatch(/HH:MM/)
  })
})

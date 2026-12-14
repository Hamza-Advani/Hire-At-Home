import { describe, expect, it } from 'vitest'
import { karachiDateOf, karachiToday, MASKED_PHONE, monthGrid } from '../../src/lib/calendar'

describe('month calendar', () => {
  // December 2026 starts on a Tuesday and has 31 days.
  const grid = monthGrid(2026, 11, [1, 2, 3, 4, 5], new Set(['2026-12-16']), '2026-12-14')
  const cells = grid.flat()

  it('lays the month out Monday first with padding', () => {
    expect(grid[0][0]).toBeNull()
    expect(grid[0][1]?.date).toBe(1)
    expect(cells.filter(Boolean)).toHaveLength(31)
    expect(cells.length % 7).toBe(0)
  })

  it('marks past, booked, free and off days', () => {
    const at = (d: number) => cells.find((c) => c?.date === d)?.state
    expect(at(13)).toBe('past')
    expect(at(14)).toBe('free') // Monday, today
    expect(at(16)).toBe('booked')
    expect(at(19)).toBe('off') // Saturday
    expect(at(20)).toBe('off') // Sunday
  })

  it('uses Karachi dates, not the browser time zone', () => {
    // 20:00 UTC on the 14th is 01:00 on the 15th in Karachi (UTC+5).
    expect(karachiDateOf('2026-12-14T20:00:00Z')).toBe('2026-12-15')
    expect(karachiToday(new Date('2026-12-14T19:30:00Z'))).toBe('2026-12-15')
  })

  it('never exposes digits in the masked phone', () => {
    expect(MASKED_PHONE.replace(/[^0-9]/g, '')).toBe('03')
  })
})

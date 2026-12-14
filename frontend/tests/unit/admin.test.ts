import { describe, expect, it } from 'vitest'
import { describeAction, mapAdminStats, mapAdminUserRow, reportLabel, slugify } from '../../src/lib/admin'
import { friendlyError } from '../../src/lib/errors'

describe('slugify', () => {
  it('makes URL-safe service slugs', () => {
    expect(slugify('Ghar ka kaam')).toBe('ghar-ka-kaam')
    expect(slugify('  Dukan / Office  ')).toBe('dukan-office')
    expect(slugify('Café & Bakery!')).toBe('cafe-bakery')
    expect(slugify('!!!')).toBe('')
    expect(slugify('a'.repeat(60))).toHaveLength(40)
  })
})


describe('admin helpers', () => {
  it('maps stats from the admin_stats JSON, numbers as numbers', () => {
    const s = mapAdminStats({ users_total: '12', open_reports: 3, bookings_per_day: [{ day: '2026-12-01', count: '2' }] })
    expect(s.usersTotal).toBe(12)
    expect(s.openReports).toBe(3)
    expect(s.workers).toBe(0)
    expect(s.bookingsPerDay).toEqual([{ day: '2026-12-01', count: 2 }])
  })

  it('maps admin user rows with safe defaults', () => {
    const u = mapAdminUserRow({
      id: 'u1', email: null, full_name: null, role: 'worker', status: null, status_reason: null,
      created_at: '2026-12-01T00:00:00Z', bookings_count: '4', reports_against: null,
    })
    expect(u).toMatchObject({ status: 'active', bookingsCount: 4, reportsAgainst: 0 })
  })

  it('labels reports and actions for people, not machines', () => {
    expect(reportLabel(204, 'abc')).toBe('R-204')
    expect(reportLabel(null, 'abcdef123')).toBe('R-abcdef')
    expect(describeAction('review_hide')).toBe('Hid review')
    expect(describeAction('something_new')).toBe('something new')
  })
})

describe('friendlyError', () => {
  it('shows messages written by our database functions', () => {
    expect(friendlyError({ code: '22023', message: 'Please give a short reason (at least 3 characters).' })).toBe(
      'Please give a short reason (at least 3 characters).',
    )
  })
  it('hides other database errors', () => {
    expect(friendlyError({ code: 'XX000', message: 'internal detail' })).toBe('Something went wrong. Please try again in a moment.')
  })
})

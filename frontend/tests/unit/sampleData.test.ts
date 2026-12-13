import { describe, expect, it } from 'vitest'
import { AREAS } from '../../src/data/areas'
import { SAMPLE_BOOKINGS, SAMPLE_EMPLOYERS, SAMPLE_REVIEWS, SAMPLE_WORKERS } from '../../src/fixtures/sampleData'
import { SERVICES } from '../../src/data/services'
import { validatePhone } from '../../src/lib/validation'

describe('seed sample data', () => {
  it('has about 12 workers and 10 reviews, all marked as samples', () => {
    expect(SAMPLE_WORKERS).toHaveLength(12)
    expect(SAMPLE_REVIEWS).toHaveLength(10)
    expect(SAMPLE_WORKERS.every((w) => w.isSample && /\(Sample\)$/.test(w.fullName))).toBe(true)
    expect(SAMPLE_REVIEWS.every((r) => r.isSample)).toBe(true)
  })

  it('uses fake, valid-format phones and example.com emails', () => {
    for (const w of SAMPLE_WORKERS) {
      expect(w.phone).toMatch(/^0399-/)
      expect(validatePhone(w.phone, true)).toBeUndefined()
      expect(w.email).toMatch(/@example\.com$/)
    }
    expect(SAMPLE_EMPLOYERS.every((e) => e.email.endsWith('@example.com'))).toBe(true)
  })

  it('has unique ids and only references known areas, services and people', () => {
    const ids = [...SAMPLE_WORKERS, ...SAMPLE_EMPLOYERS, ...SAMPLE_BOOKINGS, ...SAMPLE_REVIEWS].map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
    const areaIds = new Set(AREAS.map((a) => a.id))
    const serviceIds = new Set(SERVICES.map((s) => s.id))
    for (const w of SAMPLE_WORKERS) {
      expect(areaIds.has(w.areaId!)).toBe(true)
      expect(serviceIds.has(w.serviceId!)).toBe(true)
      for (const s of w.serviceAreas) expect(areaIds.has(s.areaId) && serviceIds.has(s.serviceId)).toBe(true)
    }
  })

  it('has exactly one review per completed booking, written by its employer', () => {
    for (const b of SAMPLE_BOOKINGS) {
      const reviews = SAMPLE_REVIEWS.filter((r) => r.bookingId === b.id)
      expect(reviews).toHaveLength(1)
      expect(reviews[0]).toMatchObject({ reviewerId: b.employerId, revieweeId: b.workerId })
    }
  })
})

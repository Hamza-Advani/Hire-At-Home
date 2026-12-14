import { describe, expect, it } from 'vitest'
import { AREAS } from '../../src/data/areas'
import { SERVICES } from '../../src/data/services'
import { SAMPLE_BOOKINGS, SAMPLE_EMPLOYERS, SAMPLE_REVIEWS, SAMPLE_WORKERS } from '../../src/fixtures/sampleData'
import { summarizeRatings } from '../../src/lib/rating'
import { HOUSEHOLD_TAGS, WORKER_TAGS } from '../../src/lib/types'
import { validatePhone } from '../../src/lib/validation'

describe('seed sample data', () => {
  it('has about 60 workers and 80 reviews, all marked as samples', () => {
    expect(SAMPLE_WORKERS).toHaveLength(60)
    expect(SAMPLE_REVIEWS).toHaveLength(80)
    expect(SAMPLE_WORKERS.every((w) => w.isSample && /\(Sample\)$/.test(w.fullName))).toBe(true)
    expect(SAMPLE_EMPLOYERS.every((e) => /\(Sample\)$/.test(e.fullName))).toBe(true)
    expect(SAMPLE_REVIEWS.every((r) => r.isSample)).toBe(true)
  })

  it('uses fake, valid-format phones and example.com emails, and no addresses', () => {
    for (const w of SAMPLE_WORKERS) {
      expect(w.phone).toMatch(/^0399-\d{7}$/)
      expect(validatePhone(w.phone, true)).toBeUndefined()
      expect(w.email).toMatch(/@example\.com$/)
      expect(w.bio).not.toMatch(/house|block|street|flat/i)
    }
    expect(SAMPLE_EMPLOYERS.every((e) => e.email.endsWith('@example.com'))).toBe(true)
  })

  it('covers every category and spreads workers across many areas', () => {
    expect(new Set(SAMPLE_WORKERS.map((w) => w.serviceId))).toEqual(new Set(SERVICES.map((s) => s.id)))
    expect(new Set(SAMPLE_WORKERS.map((w) => w.areaId)).size).toBeGreaterThanOrEqual(35)
  })

  it('keeps experience between 1 and 10 years and each rating between 3.8 and 5', () => {
    for (const w of SAMPLE_WORKERS) {
      expect(w.experienceYears).toBeGreaterThanOrEqual(1)
      expect(w.experienceYears).toBeLessThanOrEqual(10)
      const { avg, count } = summarizeRatings(SAMPLE_REVIEWS.filter((r) => r.revieweeId === w.id).map((r) => r.rating))
      expect(count, w.fullName).toBeGreaterThan(0)
      expect(avg, w.fullName).toBeGreaterThanOrEqual(3.8)
      expect(avg).toBeLessThanOrEqual(5)
    }
  })

  it('has unique ids and slugs and only references known areas, services and people', () => {
    const ids = [...SAMPLE_WORKERS, ...SAMPLE_EMPLOYERS, ...SAMPLE_BOOKINGS, ...SAMPLE_REVIEWS].map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(SAMPLE_WORKERS.map((w) => w.slug)).size).toBe(SAMPLE_WORKERS.length)
    for (const w of SAMPLE_WORKERS) expect(w.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    const areaIds = new Set(AREAS.map((a) => a.id))
    const serviceIds = new Set(SERVICES.map((s) => s.id))
    for (const w of SAMPLE_WORKERS) {
      expect(areaIds.has(w.areaId!)).toBe(true)
      expect(serviceIds.has(w.serviceId!)).toBe(true)
      for (const s of w.serviceAreas) expect(areaIds.has(s.areaId) && serviceIds.has(s.serviceId)).toBe(true)
    }
  })

  it('has at most one review per booking per reviewer, from a party to the booking, with the right tags', () => {
    for (const b of SAMPLE_BOOKINGS) {
      const reviews = SAMPLE_REVIEWS.filter((r) => r.bookingId === b.id)
      expect(reviews.length).toBeGreaterThanOrEqual(1)
      expect(new Set(reviews.map((r) => r.reviewerId)).size).toBe(reviews.length)
      for (const r of reviews) {
        const byHousehold = r.reviewerId === b.employerId
        expect(byHousehold ? r.revieweeId === b.workerId : r.reviewerId === b.workerId).toBe(true)
        const allowed: readonly string[] = byHousehold ? WORKER_TAGS : HOUSEHOLD_TAGS
        for (const t of r.tags) expect(allowed).toContain(t)
      }
    }
  })
})

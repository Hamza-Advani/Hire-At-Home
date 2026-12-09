import { describe, expect, it } from 'vitest'
import { ZONES } from '../../src/data/areas'
import {
  hasErrors,
  validateArea,
  validateBooking,
  validateComplaint,
  validateEmail,
  validateFullName,
  validateOtpCode,
  validatePhone,
  validateReview,
  validateWorkerProfile,
} from '../../src/lib/validation'

const now = new Date('2026-12-10T10:00:00Z')
const inHours = (h: number) => new Date(now.getTime() + h * 3600 * 1000).toISOString()

describe('email, name, OTP and phone', () => {
  it('validates email addresses', () => {
    expect(validateEmail('ayesha@example.com')).toBeUndefined()
    expect(validateEmail('  ayesha@example.com  ')).toBeUndefined()
    expect(validateEmail('')).toMatch(/Enter your email/)
    expect(validateEmail('ayesha@')).toMatch(/valid email/)
    expect(validateEmail('ayesha example.com')).toMatch(/valid email/)
    expect(validateEmail(`${'a'.repeat(250)}@x.com`)).toMatch(/valid email/)
  })

  it('validates names', () => {
    expect(validateFullName('')).toBeUndefined()
    expect(validateFullName('', true)).toMatch(/Enter your name/)
    expect(validateFullName('A')).toMatch(/at least 2/)
    expect(validateFullName('x'.repeat(81))).toMatch(/80 characters/)
  })

  it('validates 6-digit OTP codes', () => {
    expect(validateOtpCode('123456')).toBeUndefined()
    expect(validateOtpCode('12345')).toBeDefined()
    expect(validateOtpCode('12a456')).toBeDefined()
  })

  it('validates Pakistani mobile numbers', () => {
    expect(validatePhone('0300-1234567')).toBeUndefined()
    expect(validatePhone('03001234567')).toBeUndefined()
    expect(validatePhone('')).toBeUndefined()
    expect(validatePhone('', true)).toBeDefined()
    expect(validatePhone('021-1234567')).toMatch(/Pakistani mobile/)
    expect(validatePhone('+92 300 1234567')).toBeDefined()
  })
})

describe('booking form', () => {
  const ok = { serviceId: 1, areaId: 6, scheduledFor: inHours(24), notes: '' }

  it('accepts a valid request', () => {
    expect(hasErrors(validateBooking(ok, now))).toBe(false)
  })

  it('requires service, area and a future time within 90 days', () => {
    expect(validateBooking({ ...ok, serviceId: null }, now).serviceId).toBeDefined()
    expect(validateBooking({ ...ok, areaId: null }, now).areaId).toBeDefined()
    expect(validateBooking({ ...ok, scheduledFor: '' }, now).scheduledFor).toMatch(/Choose a date/)
    expect(validateBooking({ ...ok, scheduledFor: inHours(-1) }, now).scheduledFor).toMatch(/future/)
    expect(validateBooking({ ...ok, scheduledFor: inHours(24 * 91) }, now).scheduledFor).toMatch(/90 days/)
  })

  it('limits notes to 500 characters', () => {
    expect(validateBooking({ ...ok, notes: 'x'.repeat(501) }, now).notes).toBeDefined()
    expect(validateBooking({ ...ok, notes: 'x'.repeat(500) }, now).notes).toBeUndefined()
  })
})

describe('reviews and complaints', () => {
  it('needs 1 to 5 whole stars and a short comment', () => {
    expect(hasErrors(validateReview({ rating: 5, comment: 'Great' }))).toBe(false)
    expect(validateReview({ rating: 0, comment: '' }).rating).toBeDefined()
    expect(validateReview({ rating: 6, comment: '' }).rating).toBeDefined()
    expect(validateReview({ rating: 4.5, comment: '' }).rating).toBeDefined()
    expect(validateReview({ rating: 4, comment: 'x'.repeat(1001) }).comment).toBeDefined()
  })

  it('checks complaint subject and message lengths', () => {
    expect(hasErrors(validateComplaint({ subject: 'Late', message: 'Arrived two hours late.' }))).toBe(false)
    expect(validateComplaint({ subject: 'ab', message: 'Arrived two hours late.' }).subject).toBeDefined()
    expect(validateComplaint({ subject: 'Late', message: 'short' }).message).toBeDefined()
    expect(validateComplaint({ subject: 'x'.repeat(121), message: 'y'.repeat(2001) })).toEqual({
      subject: expect.any(String),
      message: expect.any(String),
    })
  })
})

describe('worker profile and areas', () => {
  const ok = { headline: 'Home cook', bio: '', hourlyRate: '500', serviceId: 4, areaId: 6 }

  it('accepts a valid worker profile', () => {
    expect(hasErrors(validateWorkerProfile(ok))).toBe(false)
  })

  it('checks headline, rate, service and area', () => {
    expect(validateWorkerProfile({ ...ok, headline: 'Hi' }).headline).toBeDefined()
    expect(validateWorkerProfile({ ...ok, hourlyRate: '50' }).hourlyRate).toBeDefined()
    expect(validateWorkerProfile({ ...ok, hourlyRate: '20000' }).hourlyRate).toBeDefined()
    expect(validateWorkerProfile({ ...ok, hourlyRate: '500.5' }).hourlyRate).toBeDefined()
    expect(validateWorkerProfile({ ...ok, hourlyRate: '' }).hourlyRate).toBeDefined()
    expect(validateWorkerProfile({ ...ok, serviceId: null }).serviceId).toBeDefined()
    expect(validateWorkerProfile({ ...ok, areaId: null }).areaId).toBeDefined()
  })

  it('keeps new areas inside Karachi', () => {
    expect(hasErrors(validateArea({ name: 'Tempis', zone: 'Malir', lat: '24.9', lng: '67.1' }, ZONES))).toBe(false)
    const bad = validateArea({ name: 'X', zone: 'Lahore', lat: '31.5', lng: '74.3' }, ZONES)
    expect(Object.keys(bad).sort()).toEqual(['lat', 'lng', 'name', 'zone'])
  })
})

/**
 * Client-side validation. Every rule here is enforced again on the server
 * (Edge Function checks + database CHECK constraints and functions); the
 * client copy exists to give instant, friendly feedback.
 */

export type FieldErrors<K extends string = string> = Partial<Record<K, string>>

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const PAK_MOBILE_RE = /^03\d{2}-?\d{7}$/

export const LIMITS = {
  nameMin: 2,
  nameMax: 80,
  headlineMin: 5,
  headlineMax: 120,
  bioMax: 1000,
  rateMin: 100,
  rateMax: 10000,
  notesMax: 500,
  commentMax: 1000,
  subjectMin: 3,
  subjectMax: 120,
  messageMin: 10,
  messageMax: 2000,
  bookingDaysAhead: 90,
} as const

export function hasErrors(errors: FieldErrors): boolean {
  return Object.values(errors).some(Boolean)
}

export function validateEmail(email: string): string | undefined {
  const v = email.trim()
  if (!v) return 'Enter your email address.'
  if (v.length > 254 || !EMAIL_RE.test(v)) return 'Enter a valid email address, like name@example.com.'
  return undefined
}

export function validateFullName(name: string, required = false): string | undefined {
  const v = name.trim()
  if (!v) return required ? 'Enter your name.' : undefined
  if (v.length < LIMITS.nameMin) return 'Name must be at least 2 characters.'
  if (v.length > LIMITS.nameMax) return 'Name must be 80 characters or fewer.'
  return undefined
}

export function validateOtpCode(code: string): string | undefined {
  if (!/^\d{6}$/.test(code.trim())) return 'Enter the 6-digit code from your email.'
  return undefined
}

export function validatePhone(phone: string, required = false): string | undefined {
  const v = phone.trim()
  if (!v) return required ? 'Enter your mobile number.' : undefined
  if (!PAK_MOBILE_RE.test(v)) return 'Enter a Pakistani mobile number like 0300-1234567.'
  return undefined
}

export interface BookingInput {
  serviceId: number | null
  areaId: number | null
  scheduledFor: string
  notes: string
}

export function validateBooking(input: BookingInput, now = new Date()): FieldErrors<keyof BookingInput> {
  const errors: FieldErrors<keyof BookingInput> = {}
  if (!input.serviceId) errors.serviceId = 'Choose a service.'
  if (!input.areaId) errors.areaId = 'Choose the area where the work is.'
  const when = Date.parse(input.scheduledFor)
  if (!input.scheduledFor || Number.isNaN(when)) {
    errors.scheduledFor = 'Choose a date and time.'
  } else if (when < now.getTime()) {
    errors.scheduledFor = 'Choose a time in the future.'
  } else if (when > now.getTime() + LIMITS.bookingDaysAhead * 24 * 3600 * 1000) {
    errors.scheduledFor = 'Choose a time within the next 90 days.'
  }
  if (input.notes.trim().length > LIMITS.notesMax) errors.notes = 'Notes must be 500 characters or fewer.'
  return errors
}

export interface ReviewInput {
  rating: number
  comment: string
}

export function validateReview(input: ReviewInput): FieldErrors<keyof ReviewInput> {
  const errors: FieldErrors<keyof ReviewInput> = {}
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) errors.rating = 'Choose 1 to 5 stars.'
  if (input.comment.trim().length > LIMITS.commentMax) errors.comment = 'Comment must be 1000 characters or fewer.'
  return errors
}

export interface ComplaintInput {
  subject: string
  message: string
}

export function validateComplaint(input: ComplaintInput): FieldErrors<keyof ComplaintInput> {
  const errors: FieldErrors<keyof ComplaintInput> = {}
  const subject = input.subject.trim()
  const message = input.message.trim()
  if (subject.length < LIMITS.subjectMin) errors.subject = 'Subject must be at least 3 characters.'
  else if (subject.length > LIMITS.subjectMax) errors.subject = 'Subject must be 120 characters or fewer.'
  if (message.length < LIMITS.messageMin) errors.message = 'Please describe the problem in at least 10 characters.'
  else if (message.length > LIMITS.messageMax) errors.message = 'Message must be 2000 characters or fewer.'
  return errors
}

export interface WorkerProfileInput {
  headline: string
  bio: string
  hourlyRate: string
  serviceId: number | null
  areaId: number | null
}

export function validateWorkerProfile(input: WorkerProfileInput): FieldErrors<keyof WorkerProfileInput> {
  const errors: FieldErrors<keyof WorkerProfileInput> = {}
  const headline = input.headline.trim()
  if (headline.length < LIMITS.headlineMin) errors.headline = 'Headline must be at least 5 characters.'
  else if (headline.length > LIMITS.headlineMax) errors.headline = 'Headline must be 120 characters or fewer.'
  if (input.bio.trim().length > LIMITS.bioMax) errors.bio = 'About you must be 1000 characters or fewer.'
  const rate = Number(input.hourlyRate)
  if (!input.hourlyRate.trim() || !Number.isInteger(rate) || rate < LIMITS.rateMin || rate > LIMITS.rateMax) {
    errors.hourlyRate = 'Enter a whole number of rupees between 100 and 10,000.'
  }
  if (!input.serviceId) errors.serviceId = 'Choose your main service.'
  if (!input.areaId) errors.areaId = 'Choose your main area.'
  return errors
}

export interface AreaInput {
  name: string
  zone: string
  lat: string
  lng: string
}

export function validateArea(input: AreaInput, zones: readonly string[]): FieldErrors<keyof AreaInput> {
  const errors: FieldErrors<keyof AreaInput> = {}
  const name = input.name.trim()
  if (name.length < 2 || name.length > 60) errors.name = 'Area name must be 2 to 60 characters.'
  if (!zones.includes(input.zone)) errors.zone = 'Choose a zone.'
  const lat = Number(input.lat)
  const lng = Number(input.lng)
  if (!input.lat.trim() || Number.isNaN(lat) || lat < 24.7 || lat > 25.3) errors.lat = 'Latitude must be within Karachi (24.70 to 25.30).'
  if (!input.lng.trim() || Number.isNaN(lng) || lng < 66.6 || lng > 67.6) errors.lng = 'Longitude must be within Karachi (66.60 to 67.60).'
  return errors
}

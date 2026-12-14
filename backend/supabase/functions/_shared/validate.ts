// Request validation for the Edge Function. Mirrors src/lib/validation.ts;
// the database re-checks everything with CHECK constraints and functions.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export class ValidationError extends Error {}

export function str(value: unknown, field: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new ValidationError(`${field} is required.`)
  const v = value.trim()
  if (v.length < min) throw new ValidationError(`${field} must be at least ${min} characters.`)
  if (v.length > max) throw new ValidationError(`${field} must be ${max} characters or fewer.`)
  return v
}

export function optionalStr(value: unknown, field: string, max: number): string | null {
  if (value === undefined || value === null || value === '') return null
  return str(value, field, 0, max)
}

export function email(value: unknown): string {
  const v = str(value, 'Email', 5, 254).toLowerCase()
  if (!EMAIL_RE.test(v)) throw new ValidationError('Enter a valid email address.')
  return v
}

export function uuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) throw new ValidationError(`${field} is invalid.`)
  return value
}

export function optionalUuid(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null
  return uuid(value, field)
}

export function int(value: unknown, field: string, min: number, max: number): number {
  const n = typeof value === 'string' ? Number(value) : value
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) {
    throw new ValidationError(`${field} is invalid.`)
  }
  return n
}

export function isoDate(value: unknown, field: string): string {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new ValidationError(`${field} is invalid.`)
  }
  return new Date(value).toISOString()
}

export function oneOf<T extends string>(value: unknown, field: string, options: readonly T[]): T {
  if (typeof value !== 'string' || !options.includes(value as T)) {
    throw new ValidationError(`${field} is invalid.`)
  }
  return value as T
}

/** Review tags the database accepts (it also checks which side may use which). */
export const REVIEW_TAGS = [
  'Punctual',
  'Careful',
  'Clean work',
  'Friendly',
  'Clear instructions',
  'Respectful',
  'On time',
  'Safe home',
] as const

/** Optional list of up to four distinct tags from REVIEW_TAGS. */
export function tags(value: unknown): string[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.length > 4) throw new ValidationError('Tags are invalid.')
  const out = value.map((t) => oneOf(t, 'Tag', REVIEW_TAGS))
  return [...new Set(out)]
}

/** Booking length in whole hours; defaults to four (a morning). */
export function durationHours(value: unknown): number {
  return value === undefined || value === null ? 4 : int(value, 'Duration', 1, 12)
}

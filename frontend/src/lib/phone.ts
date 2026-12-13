import type { BookingStatus } from './types'

/**
 * Phone privacy rule (mirrors booking_contact_phone() in the database):
 * a worker's phone is shown only to the employer of a booking, and only while
 * that booking is accepted. Nobody else ever sees it, and it never appears on
 * the public profile.
 */
export function canShowWorkerPhone(status: BookingStatus, viewerIsBookingEmployer: boolean): boolean {
  return viewerIsBookingEmployer && status === 'accepted'
}

/** Mask all but the last two digits: "0300-1234567" -> "03XX-XXXXX67". */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return 'Hidden'
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 4) return 'Hidden'
  const masked = digits.slice(0, 2) + 'X'.repeat(digits.length - 4) + digits.slice(-2)
  return masked.length === 11 ? `${masked.slice(0, 4)}-${masked.slice(4)}` : masked
}

/** What the booking card shows in the phone slot. */
export function phoneDisplay(
  status: BookingStatus,
  viewerIsBookingEmployer: boolean,
  phone: string | null | undefined,
): string {
  if (!canShowWorkerPhone(status, viewerIsBookingEmployer)) {
    return status === 'requested'
      ? 'Shared after the worker accepts'
      : 'Not shared'
  }
  return phone ? formatPakPhone(phone) : 'Not provided yet'
}

/** Normalise to 03XX-XXXXXXX when the number is an 11-digit Pakistani mobile. */
export function formatPakPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return /^03\d{9}$/.test(digits) ? `${digits.slice(0, 4)}-${digits.slice(4)}` : phone
}

/** tel: link for a formatted number. */
export function telHref(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return `tel:+92${digits.replace(/^0/, '')}`
}

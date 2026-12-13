import type { Zone } from '../data/areas'

export type Role = 'employer' | 'worker' | 'admin'

export const BOOKING_STATUSES = ['requested', 'accepted', 'declined', 'completed', 'cancelled'] as const
export type BookingStatus = (typeof BOOKING_STATUSES)[number]

export interface AreaRef {
  id: number
  name: string
  zone: Zone
  lat: number
  lng: number
}

export interface ServiceRef {
  id: number
  name: string
  slug: string
  description?: string | null
}

export interface ServiceAreaLink {
  areaId: number
  serviceId: number
}

export interface WorkerSummary {
  id: string
  fullName: string
  headline: string
  bio: string
  serviceId: number | null
  areaId: number | null
  hourlyRate: number | null
  isAvailable: boolean
  ratingAvg: number
  ratingCount: number
  isSample: boolean
  /** Extra (area, service) pairs the worker covers besides their main area. */
  serviceAreas: ServiceAreaLink[]
}

export interface AvailabilityWindow {
  id?: string
  /** 0 = Sunday ... 6 = Saturday */
  day: number
  /** "HH:MM" 24-hour */
  startTime: string
  endTime: string
}

export interface Review {
  id: string
  bookingId: string | null
  reviewerId: string | null
  revieweeId: string
  reviewerName: string | null
  rating: number
  comment: string | null
  createdAt: string
  isSample: boolean
}

export interface WorkerDetail extends WorkerSummary {
  availability: AvailabilityWindow[]
  reviews: Review[]
}

export interface Booking {
  id: string
  employerId: string
  workerId: string
  employerName: string | null
  workerName: string | null
  status: BookingStatus
  scheduledFor: string | null
  notes: string | null
  serviceId: number | null
  areaId: number | null
  createdAt: string
  isSample: boolean
}

export interface Profile {
  id: string
  fullName: string | null
  role: Role
  phone: string | null
}

export type ReportStatus = 'open' | 'in_review' | 'resolved'
export type ReportTarget = 'review' | 'user' | 'booking'

export interface Complaint {
  id: string
  /** Readable number shown as R-123 (null before the admin migration). */
  refNo: number | null
  reporterId: string
  bookingId: string | null
  targetType: ReportTarget | null
  targetId: string | null
  subject: string
  message: string
  status: ReportStatus
  adminNote: string | null
  createdAt: string
  resolvedAt: string | null
}

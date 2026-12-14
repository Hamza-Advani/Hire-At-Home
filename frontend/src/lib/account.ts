/**
 * Data access for signed-in users. Row Level Security decides what each user
 * can read or change; protected writes (bookings, reviews, complaints) go
 * through the turnstile-verify Edge Function.
 */
import { callProtected } from './edge'
import { breadcrumb } from './monitoring'
import { requireSupabase } from './supabase'
import type { AvailabilityWindow, Booking, BookingStatus, Complaint, ReportStatus, ReportTarget, ServiceAreaLink } from './types'

/* ------------------------------------------------------------------ */
/* Bookings                                                            */
/* ------------------------------------------------------------------ */

interface BookingRow {
  id: string
  employer_id: string
  worker_id: string
  status: BookingStatus
  scheduled_for: string | null
  notes: string | null
  service_id: number | null
  area_id: number | null
  created_at: string
  is_sample: boolean | null
  duration_hours?: number | null
  employer: { full_name: string | null } | null
  worker: { slug?: string | null; profile: { full_name: string | null } | null } | null
}

export function mapBookingRow(r: BookingRow): Booking {
  return {
    id: r.id,
    employerId: r.employer_id,
    workerId: r.worker_id,
    employerName: r.employer?.full_name ?? null,
    workerName: r.worker?.profile?.full_name ?? null,
    status: r.status,
    scheduledFor: r.scheduled_for,
    notes: r.notes,
    serviceId: r.service_id,
    areaId: r.area_id,
    createdAt: r.created_at,
    isSample: !!r.is_sample,
    durationHours: r.duration_hours ?? 4,
    workerSlug: r.worker?.slug ?? null,
  }
}

const BOOKING_SELECT =
  'id, employer_id, worker_id, status, scheduled_for, notes, service_id, area_id, created_at, is_sample, duration_hours, ' +
  'employer:profiles!employer_id(full_name), worker:worker_profiles!worker_id(slug, profile:profiles(full_name))'

/** Bookings the signed-in user is a party to (RLS filters the rest). */
export async function listMyBookings(): Promise<Booking[]> {
  const { data, error } = await (await requireSupabase())
    .from('bookings')
    .select(BOOKING_SELECT)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw error
  return ((data ?? []) as unknown as BookingRow[]).map(mapBookingRow)
}

/** Admin: every booking (RLS allows admins to read all). */
export const listAllBookings = listMyBookings

export interface BookingRequest {
  workerId: string
  serviceId: number
  areaId: number
  scheduledFor: string
  notes: string
  /** 1 to 12; the server defaults to 4. */
  durationHours?: number
}

export async function requestBooking(req: BookingRequest, captchaToken: string): Promise<string> {
  breadcrumb('booking', 'booking requested', { workerId: req.workerId })
  const res = await callProtected<{ ok: true; id: string }>('booking', captchaToken, {
    workerId: req.workerId,
    serviceId: req.serviceId,
    areaId: req.areaId,
    scheduledFor: new Date(req.scheduledFor).toISOString(),
    notes: req.notes.trim() || null,
    durationHours: req.durationHours,
  })
  return res.id
}

export async function updateBookingStatus(bookingId: string, status: BookingStatus): Promise<void> {
  breadcrumb('booking', `status -> ${status}`, { bookingId })
  const { error } = await (await requireSupabase()).rpc('update_booking_status', { p_booking: bookingId, p_status: status })
  if (error) throw error
}

/** The worker's phone, returned by the database only to the employer of an accepted booking. */
export async function getContactPhone(bookingId: string): Promise<string | null> {
  const { data, error } = await (await requireSupabase()).rpc('booking_contact_phone', { p_booking: bookingId })
  if (error) throw error
  return (data as string | null) ?? null
}

/* ------------------------------------------------------------------ */
/* Rehire: hiring history and favourites                               */
/* ------------------------------------------------------------------ */

export interface PastWorker {
  workerId: string
  workerName: string | null
  headline: string | null
  serviceName: string | null
  areaName: string | null
  ratingAvg: number
  isAvailable: boolean
  isSample: boolean
  completedBookings: number
  totalBookings: number
  lastBookedAt: string
}

export async function listHiringHistory(employerId: string): Promise<PastWorker[]> {
  const { data, error } = await (await requireSupabase())
    .from('hiring_history')
    .select('*')
    .eq('employer_id', employerId)
    .order('last_booked_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((r) => ({
    workerId: r.worker_id,
    workerName: r.worker_name,
    headline: r.headline,
    serviceName: r.service_name,
    areaName: r.area_name,
    ratingAvg: Number(r.rating_avg ?? 0),
    isAvailable: !!r.is_available,
    isSample: !!r.is_sample,
    completedBookings: Number(r.completed_bookings ?? 0),
    totalBookings: Number(r.total_bookings ?? 0),
    lastBookedAt: r.last_booked_at,
  }))
}

export async function listFavouriteIds(): Promise<Set<string>> {
  const { data, error } = await (await requireSupabase()).from('favourites').select('worker_id')
  if (error) throw error
  return new Set((data ?? []).map((r) => r.worker_id as string))
}

export async function setFavourite(employerId: string, workerId: string, on: boolean): Promise<void> {
  const client = await requireSupabase()
  const { error } = on
    ? await client.from('favourites').upsert({ employer_id: employerId, worker_id: workerId })
    : await client.from('favourites').delete().eq('employer_id', employerId).eq('worker_id', workerId)
  if (error) throw error
}

/* ------------------------------------------------------------------ */
/* Reviews                                                             */
/* ------------------------------------------------------------------ */

/** Booking ids the user has already reviewed. */
export async function listMyReviewedBookingIds(userId: string): Promise<Set<string>> {
  const { data, error } = await (await requireSupabase()).from('reviews').select('booking_id').eq('reviewer_id', userId)
  if (error) throw error
  return new Set((data ?? []).map((r) => r.booking_id as string))
}

export async function submitReview(
  input: { bookingId: string; rating: number; comment: string; tags?: readonly string[] },
  captchaToken: string,
): Promise<void> {
  breadcrumb('review', 'review submitted', { bookingId: input.bookingId })
  await callProtected('review', captchaToken, {
    bookingId: input.bookingId,
    rating: input.rating,
    comment: input.comment.trim() || null,
    tags: input.tags ?? [],
  })
}

/** A household's average rating from workers (household_rating; signed-in users only). */
export async function getHouseholdRating(employerId: string): Promise<{ avg: number; count: number }> {
  const { data, error } = await (await requireSupabase()).rpc('household_rating', { p_employer: employerId })
  if (error) throw error
  const row = ((data ?? []) as Array<{ rating_avg: number | string; rating_count: number }>)[0]
  return { avg: Number(row?.rating_avg ?? 0), count: row?.rating_count ?? 0 }
}

/* ------------------------------------------------------------------ */
/* Own profile                                                         */
/* ------------------------------------------------------------------ */

export async function updateMyProfile(userId: string, fullName: string, phone: string): Promise<void> {
  const { error } = await (await requireSupabase())
    .from('profiles')
    .update({ full_name: fullName.trim() || null, phone: phone.trim() || null })
    .eq('id', userId)
  if (error) throw error
}

export interface MyWorkerProfile {
  headline: string
  bio: string
  hourlyRate: number | null
  isAvailable: boolean
  serviceId: number | null
  areaId: number | null
  availability: AvailabilityWindow[]
  serviceAreas: ServiceAreaLink[]
  ratingAvg: number
  ratingCount: number
  slug: string | null
}

export async function getMyWorkerProfile(userId: string): Promise<MyWorkerProfile | null> {
  const client = await requireSupabase()
  const [wp, av, sa] = await Promise.all([
    client
      .from('worker_profiles')
      .select('headline, bio, hourly_rate, is_available, service_id, area_id, rating_avg, rating_count, slug')
      .eq('id', userId)
      .maybeSingle(),
    client.from('availability').select('id, day, start_time, end_time').eq('worker_id', userId).order('day'),
    client.from('service_areas').select('area_id, service_id').eq('worker_id', userId),
  ])
  if (wp.error) throw wp.error
  if (av.error) throw av.error
  if (sa.error) throw sa.error
  if (!wp.data) return null
  return {
    headline: wp.data.headline ?? '',
    bio: wp.data.bio ?? '',
    hourlyRate: wp.data.hourly_rate,
    isAvailable: wp.data.is_available,
    serviceId: wp.data.service_id,
    areaId: wp.data.area_id,
    availability: (av.data ?? []).map((a) => ({
      id: a.id,
      day: a.day,
      startTime: String(a.start_time).slice(0, 5),
      endTime: String(a.end_time).slice(0, 5),
    })),
    serviceAreas: (sa.data ?? []).map((r) => ({ areaId: r.area_id, serviceId: r.service_id })),
    ratingAvg: Number(wp.data.rating_avg ?? 0),
    ratingCount: wp.data.rating_count ?? 0,
    slug: (wp.data.slug as string | null) ?? null,
  }
}

export async function updateMyWorkerProfile(
  userId: string,
  p: { headline: string; bio: string; hourlyRate: number; serviceId: number; areaId: number },
): Promise<void> {
  const { error } = await (await requireSupabase())
    .from('worker_profiles')
    .update({
      headline: p.headline.trim(),
      bio: p.bio.trim() || null,
      hourly_rate: p.hourlyRate,
      service_id: p.serviceId,
      area_id: p.areaId,
    })
    .eq('id', userId)
  if (error) throw error
}

export async function setMyAvailability(userId: string, isAvailable: boolean): Promise<void> {
  const { error } = await (await requireSupabase()).from('worker_profiles').update({ is_available: isAvailable }).eq('id', userId)
  if (error) throw error
}

/** Replace the worker's weekly schedule. */
export async function saveMySchedule(userId: string, windows: AvailabilityWindow[]): Promise<void> {
  const client = await requireSupabase()
  const del = await client.from('availability').delete().eq('worker_id', userId)
  if (del.error) throw del.error
  if (windows.length === 0) return
  const ins = await client.from('availability').insert(
    windows.map((w) => ({ worker_id: userId, day: w.day, start_time: w.startTime, end_time: w.endTime })),
  )
  if (ins.error) throw ins.error
}

/** Replace the extra (area, service) pairs a worker covers. */
export async function saveMyServiceAreas(userId: string, links: ServiceAreaLink[]): Promise<void> {
  const client = await requireSupabase()
  const del = await client.from('service_areas').delete().eq('worker_id', userId)
  if (del.error) throw del.error
  if (links.length === 0) return
  const ins = await client
    .from('service_areas')
    .insert(links.map((l) => ({ worker_id: userId, area_id: l.areaId, service_id: l.serviceId })))
  if (ins.error) throw ins.error
}

/* ------------------------------------------------------------------ */
/* Complaints                                                          */
/* ------------------------------------------------------------------ */

interface ComplaintRow {
  id: string
  ref_no?: number | null
  reporter_id: string
  booking_id: string | null
  target_type?: ReportTarget | null
  target_id?: string | null
  subject: string
  message: string
  status: ReportStatus
  admin_note: string | null
  created_at: string
  resolved_at: string | null
}

export function mapComplaintRow(r: ComplaintRow): Complaint {
  return {
    id: r.id,
    refNo: r.ref_no ?? null,
    reporterId: r.reporter_id,
    bookingId: r.booking_id,
    targetType: r.target_type ?? null,
    targetId: r.target_id ?? null,
    subject: r.subject,
    message: r.message,
    status: r.status,
    adminNote: r.admin_note,
    createdAt: r.created_at,
    resolvedAt: r.resolved_at,
  }
}

/** Own complaints, or every complaint for admins (RLS decides). */
export async function listComplaints(): Promise<Complaint[]> {
  const { data, error } = await (await requireSupabase())
    .from('complaints')
    .select('id, ref_no, reporter_id, booking_id, target_type, target_id, subject, message, status, admin_note, created_at, resolved_at')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw error
  return ((data ?? []) as ComplaintRow[]).map(mapComplaintRow)
}

export async function submitComplaint(
  input: { subject: string; message: string; bookingId: string | null },
  captchaToken: string,
): Promise<void> {
  breadcrumb('complaint', 'complaint submitted')
  await callProtected('complaint', captchaToken, {
    subject: input.subject.trim(),
    message: input.message.trim(),
    bookingId: input.bookingId || null,
  })
}

/** Report a published review to the moderators (signed-in users, rate-limited in the database). */
export async function reportReview(reviewId: string, reason: string): Promise<void> {
  breadcrumb('complaint', 'review reported')
  const { error } = await (await requireSupabase()).rpc('report_review', { p_review: reviewId, p_reason: reason.trim() })
  if (error) throw error
}

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

/** Report a worker profile to the admins (report_worker: once while open, 10/hour). */
export async function reportWorker(workerId: string, reason: string): Promise<void> {
  const { error } = await (await requireSupabase()).rpc('report_worker', { p_worker: workerId, p_reason: reason.trim() })
  if (error) throw error
}

/**
 * Read access to public marketplace data (areas, services, workers, reviews).
 * Always reads Supabase. Only the E2E/dev build may fall back to the bundled
 * test fixtures (see useTestFixtures). All queries use the Supabase query builder, which sends
 * parameterised requests; no SQL is ever built from user input.
 */
import { AREAS } from '../data/areas'
import { SERVICES } from '../data/services'
import { useTestFixtures } from './env'
import { summarizeRatings } from './rating'
import { BackendUnavailableError, getSupabase } from './supabase'
import type { AreaRef, AvailabilityWindow, Review, ServiceRef, WorkerDetail, WorkerSummary } from './types'

const MAX_WORKERS = 500

/* ------------------------------------------------------------------ */
/* Test fixtures (E2E and local dev only)                              */
/* ------------------------------------------------------------------ */

async function fixtures() {
  // Inline env checks (not useTestFixtures) so Vite can drop this import from production bundles.
  if ((import.meta.env.MODE === 'e2e' || import.meta.env.DEV) && useTestFixtures) return import('../fixtures/sampleData')
  throw new BackendUnavailableError()
}

async function fixtureWorkers(): Promise<WorkerSummary[]> {
  const { SAMPLE_REVIEWS, SAMPLE_WORKERS, SAMPLE_BOOKINGS } = await fixtures()
  return SAMPLE_WORKERS.map((w) => {
    const received = SAMPLE_REVIEWS.filter((r) => r.revieweeId === w.id)
    const { avg, count } = summarizeRatings(received.map((r) => r.rating))
    const { email: _email, phone: _phone, availability, ...rest } = w
    return {
      ...rest,
      isSample: true,
      ratingAvg: avg,
      ratingCount: count,
      employersConfirmed: new Set(SAMPLE_BOOKINGS.filter((b) => b.workerId === w.id).map((b) => b.employerId)).size,
      availableDays: daysOf(availability),
    }
  })
}

/** Distinct days (0 = Sunday) that have at least one availability window. */
export function daysOf(windows: ReadonlyArray<{ day: number }>): number[] {
  return [...new Set(windows.map((w) => w.day))].sort((a, b) => a - b)
}

/** Tag counts and the 1 to 5 star breakdown for a set of reviews. */
export function reviewStats(reviews: ReadonlyArray<Pick<Review, 'rating' | 'tags'>>) {
  const tagCounts: Record<string, number> = {}
  const ratingBreakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as WorkerDetail['ratingBreakdown']
  for (const r of reviews) {
    for (const t of r.tags) tagCounts[t] = (tagCounts[t] ?? 0) + 1
    if (r.rating >= 1 && r.rating <= 5) ratingBreakdown[r.rating as 1 | 2 | 3 | 4 | 5]++
  }
  return { tagCounts, ratingBreakdown }
}

/* ------------------------------------------------------------------ */
/* Row mapping                                                         */
/* ------------------------------------------------------------------ */

interface WorkerRow {
  id: string
  headline: string | null
  bio: string | null
  hourly_rate: number | null
  is_available: boolean
  rating_avg: number | string | null
  rating_count: number | null
  is_sample: boolean | null
  service_id: number | null
  area_id: number | null
  profile: { full_name: string | null } | null
  service_areas: Array<{ area_id: number; service_id: number }> | null
  // Prototype fields (20261214000100); optional so older rows still map.
  slug?: string | null
  experience_years?: number | null
  employment_type?: string | null
  skills?: string[] | null
  languages?: string[] | null
  shift?: string | null
  phone_verified?: boolean | null
  availability?: Array<{ day: number }> | null
}

const WORKER_SELECT =
  'id, headline, bio, hourly_rate, is_available, rating_avg, rating_count, is_sample, service_id, area_id, ' +
  'slug, experience_years, employment_type, skills, languages, shift, phone_verified, ' +
  'profile:profiles(full_name), service_areas(area_id, service_id), availability(day)'

export function mapWorkerRow(row: WorkerRow, employersConfirmed = 0): WorkerSummary {
  return {
    id: row.id,
    fullName: row.profile?.full_name?.trim() || 'HireAtHome worker',
    headline: row.headline ?? '',
    bio: row.bio ?? '',
    serviceId: row.service_id,
    areaId: row.area_id,
    hourlyRate: row.hourly_rate,
    isAvailable: row.is_available,
    ratingAvg: Number(row.rating_avg ?? 0),
    ratingCount: row.rating_count ?? 0,
    isSample: !!row.is_sample,
    serviceAreas: (row.service_areas ?? []).map((s) => ({ areaId: s.area_id, serviceId: s.service_id })),
    slug: row.slug ?? row.id,
    experienceYears: row.experience_years ?? 0,
    employmentType: row.employment_type === 'full_time' ? 'full_time' : 'part_time',
    skills: row.skills ?? [],
    languages: row.languages ?? [],
    shift: row.shift ?? null,
    phoneVerified: !!row.phone_verified,
    employersConfirmed,
    availableDays: daysOf(row.availability ?? []),
  }
}

interface ReviewRow {
  id: string
  booking_id: string | null
  reviewer_id: string | null
  reviewee_id: string
  rating: number
  comment: string | null
  created_at: string
  is_sample: boolean | null
  tags?: string[] | null
  /** From public_reviews(): "Sana A." */
  reviewer_short_name?: string | null
  reviewer?: { full_name: string | null } | null
}

export function mapReviewRow(row: ReviewRow): Review {
  return {
    id: row.id,
    bookingId: row.booking_id,
    reviewerId: row.reviewer_id,
    revieweeId: row.reviewee_id,
    reviewerName: row.reviewer_short_name ?? row.reviewer?.full_name ?? null,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.created_at,
    isSample: !!row.is_sample,
    tags: row.tags ?? [],
  }
}

interface TrustRow {
  worker_id: string
  employers_confirmed: number
  jobs_done: number
  tag_counts: Record<string, number> | null
  rating_breakdown: Record<string, number> | null
}

const hhmm = (t: string) => t.slice(0, 5)

/* ------------------------------------------------------------------ */
/* Queries                                                             */
/* ------------------------------------------------------------------ */

export async function listAreas(): Promise<AreaRef[]> {
  const supabase = await getSupabase()
  if (!supabase) return AREAS
  const { data, error } = await supabase.from('areas').select('id, name, zone, lat, lng').order('name')
  if (error) throw error
  return (data ?? []).map((a) => ({ ...a, lat: Number(a.lat), lng: Number(a.lng) })) as AreaRef[]
}

export async function listServices(): Promise<ServiceRef[]> {
  const supabase = await getSupabase()
  if (!supabase) return SERVICES
  const { data, error } = await supabase
    .from('services')
    .select('id, name, slug, description, icon_key, is_active, sort_order')
    .order('sort_order')
  if (error) throw error
  return (data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    slug: s.slug,
    description: s.description,
    iconKey: s.icon_key,
    isActive: s.is_active,
    sortOrder: s.sort_order,
  }))
}

/**
 * All worker profiles (Karachi-only marketplace, capped at 500). Filtering
 * happens client-side with filterWorkers() so the E2E fixtures and live data
 * behave identically and the logic is unit-tested.
 */
export async function listWorkers(): Promise<WorkerSummary[]> {
  const supabase = await getSupabase()
  if (!supabase) return fixtureWorkers()
  const { data, error } = await supabase
    .from('worker_profiles')
    .select(WORKER_SELECT)
    .not('headline', 'is', null)
    .order('rating_avg', { ascending: false })
    .limit(MAX_WORKERS)
  if (error) throw error
  // Trust counts come from a separate function; a failure there only hides the badge.
  const trust = await supabase.rpc('worker_trust')
  const confirmed = new Map<string, number>()
  for (const t of (trust.data ?? []) as TrustRow[]) confirmed.set(t.worker_id, t.employers_confirmed)
  return ((data ?? []) as unknown as WorkerRow[]).map((row) => mapWorkerRow(row, confirmed.get(row.id) ?? 0))
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** A worker by id or by slug ("rubina-b"). */
export async function getWorker(idOrSlug: string): Promise<WorkerDetail | null> {
  const byId = UUID_RE.test(idOrSlug)
  if (!byId && (!SLUG_RE.test(idOrSlug) || idOrSlug.length > 60)) return null
  const supabase = await getSupabase()

  if (!supabase) {
    const { SAMPLE_REVIEWS, SAMPLE_WORKERS, SAMPLE_BOOKINGS } = await fixtures()
    const worker = (await fixtureWorkers()).find((w) => (byId ? w.id === idOrSlug : w.slug === idOrSlug))
    const sample = SAMPLE_WORKERS.find((w) => w.id === worker?.id)
    if (!worker || !sample) return null
    const reviews = SAMPLE_REVIEWS.filter((r) => r.revieweeId === worker.id).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    )
    return {
      ...worker,
      availability: sample.availability,
      reviews,
      jobsDone: SAMPLE_BOOKINGS.filter((b) => b.workerId === worker.id).length,
      ...reviewStats(reviews),
    }
  }

  const found = await supabase
    .from('worker_profiles')
    .select(WORKER_SELECT)
    .eq(byId ? 'id' : 'slug', idOrSlug)
    .maybeSingle()
  if (found.error) throw found.error
  if (!found.data) return null
  const id = (found.data as unknown as WorkerRow).id

  const [workerRes, availRes, reviewRes, trustRes] = await Promise.all([
    Promise.resolve(found),
    supabase.from('availability').select('id, day, start_time, end_time').eq('worker_id', id).order('day'),
    supabase.rpc('public_reviews', { p_reviewee: id, p_limit: 50 }),
    supabase.rpc('worker_trust', { p_worker: id }),
  ])
  if (workerRes.error) throw workerRes.error
  if (!workerRes.data) return null
  if (availRes.error) throw availRes.error
  if (reviewRes.error) throw reviewRes.error

  const availability: AvailabilityWindow[] = (availRes.data ?? []).map((a) => ({
    id: a.id as string,
    day: a.day as number,
    startTime: hhmm(a.start_time as string),
    endTime: hhmm(a.end_time as string),
  }))

  const trust = ((trustRes.data ?? []) as TrustRow[])[0]
  const reviews = ((reviewRes.data ?? []) as unknown as ReviewRow[]).map(mapReviewRow)
  const stats = reviewStats(reviews)
  return {
    ...mapWorkerRow(workerRes.data as unknown as WorkerRow, trust?.employers_confirmed ?? 0),
    availability,
    reviews,
    jobsDone: trust?.jobs_done ?? 0,
    tagCounts: trust?.tag_counts ?? stats.tagCounts,
    ratingBreakdown: stats.ratingBreakdown,
  }
}

export interface BusySlot {
  startsAt: string
  durationHours: number
}

/** A worker's accepted bookings as times only (no names), for the calendar and slot picker. */
export async function getBusySlots(workerId: string, from: Date, days: number): Promise<BusySlot[]> {
  const supabase = await getSupabase()
  // Fixture workers have only past, completed sample bookings: nothing is busy.
  if (!supabase) return []
  const { data, error } = await supabase.rpc('worker_busy_slots', {
    p_worker: workerId,
    p_from: from.toISOString(),
    p_days: days,
  })
  if (error) throw error
  return ((data ?? []) as Array<{ starts_at: string; duration_hours: number }>).map((r) => ({
    startsAt: r.starts_at,
    durationHours: r.duration_hours,
  }))
}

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
  const { SAMPLE_REVIEWS, SAMPLE_WORKERS } = await fixtures()
  return SAMPLE_WORKERS.map((w) => {
    const { avg, count } = summarizeRatings(
      SAMPLE_REVIEWS.filter((r) => r.revieweeId === w.id).map((r) => r.rating),
    )
    return {
      id: w.id,
      fullName: w.fullName,
      headline: w.headline,
      bio: w.bio,
      serviceId: w.serviceId,
      areaId: w.areaId,
      hourlyRate: w.hourlyRate,
      isAvailable: w.isAvailable,
      isSample: true,
      serviceAreas: w.serviceAreas,
      ratingAvg: avg,
      ratingCount: count,
    }
  })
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
}

const WORKER_SELECT =
  'id, headline, bio, hourly_rate, is_available, rating_avg, rating_count, is_sample, service_id, area_id, ' +
  'profile:profiles(full_name), service_areas(area_id, service_id)'

export function mapWorkerRow(row: WorkerRow): WorkerSummary {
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
  reviewer: { full_name: string | null } | null
}

export function mapReviewRow(row: ReviewRow): Review {
  return {
    id: row.id,
    bookingId: row.booking_id,
    reviewerId: row.reviewer_id,
    revieweeId: row.reviewee_id,
    reviewerName: row.reviewer?.full_name ?? null,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.created_at,
    isSample: !!row.is_sample,
  }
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
  const { data, error } = await supabase.from('services').select('id, name, slug, description').order('id')
  if (error) throw error
  return (data ?? []) as ServiceRef[]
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
  return ((data ?? []) as unknown as WorkerRow[]).map(mapWorkerRow)
}

export async function getWorker(id: string): Promise<WorkerDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const supabase = await getSupabase()

  if (!supabase) {
    const { SAMPLE_REVIEWS, SAMPLE_WORKERS } = await fixtures()
    const worker = (await fixtureWorkers()).find((w) => w.id === id)
    const sample = SAMPLE_WORKERS.find((w) => w.id === id)
    if (!worker || !sample) return null
    return {
      ...worker,
      availability: sample.availability,
      reviews: SAMPLE_REVIEWS.filter((r) => r.revieweeId === id).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    }
  }

  const [workerRes, availRes, reviewRes] = await Promise.all([
    supabase.from('worker_profiles').select(WORKER_SELECT).eq('id', id).maybeSingle(),
    supabase.from('availability').select('id, day, start_time, end_time').eq('worker_id', id).order('day'),
    supabase
      .from('reviews')
      .select('id, booking_id, reviewer_id, reviewee_id, rating, comment, created_at, is_sample, reviewer:profiles!reviewer_id(full_name)')
      .eq('reviewee_id', id)
      .order('created_at', { ascending: false })
      .limit(50),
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

  return {
    ...mapWorkerRow(workerRes.data as unknown as WorkerRow),
    availability,
    reviews: ((reviewRes.data ?? []) as unknown as ReviewRow[]).map(mapReviewRow),
  }
}

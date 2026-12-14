/**
 * Seeds sample data and the admin account. Safe to run more than once.
 *
 *   npm run seed              (reads .env.local)
 *   npm run seed -- --remove  (deletes all sample rows and sample sign-in accounts)
 *
 * Needs VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. ADMIN_EMAIL and
 * ADMIN_PASSWORD are optional; when set, that account gets the admin role.
 *
 * - 60 sample workers and 12 sample households, each a real auth account with
 *   a random password that is generated here and never printed or stored.
 * - 70 completed sample bookings and 80 sample reviews (70 households rating
 *   workers, 10 workers rating households). Ratings are recalculated by the
 *   reviews trigger.
 * - Everything is marked is_sample = true (and user metadata is_sample = "true"),
 *   so supabase/scripts/remove_sample_data.sql can delete it all.
 *
 * This script runs only on a developer machine. The service role key must
 * never be used in frontend code.
 */
import { randomBytes } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SAMPLE_BOOKINGS, SAMPLE_EMPLOYERS, SAMPLE_REVIEWS, SAMPLE_WORKERS } from '../../frontend/src/fixtures/sampleData'

const DAY_MS = 86_400_000

function env(name: string, required = true): string | undefined {
  const value = process.env[name]?.trim()
  if (required && !value) {
    console.error(`Missing ${name}. Add it to .env.local (see .env.example).`)
    process.exit(1)
  }
  return value || undefined
}

/** A strong random password. Never logged: sample accounts sign in by email code only. */
const randomPassword = () => randomBytes(24).toString('base64url')

function check(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label}: ${error.message}`)
}

async function ensureUser(
  db: SupabaseClient,
  user: { id: string; email: string; role: 'worker' | 'employer'; fullName: string },
): Promise<'created' | 'existing'> {
  const metadata = { role: user.role, full_name: user.fullName, is_sample: 'true' }
  const found = await db.auth.admin.getUserById(user.id)
  if (found.data.user) {
    // Keep the existing password; only refresh the metadata.
    const { error } = await db.auth.admin.updateUserById(user.id, { user_metadata: metadata })
    check(`update ${user.email}`, error)
    return 'existing'
  }
  const { error } = await db.auth.admin.createUser({
    id: user.id,
    email: user.email,
    password: randomPassword(),
    email_confirm: true,
    user_metadata: metadata,
  })
  check(`create ${user.email}`, error)
  return 'created'
}

async function findUserByEmail(db: SupabaseClient, email: string) {
  const wanted = email.toLowerCase()
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 })
    check('list users', error)
    const hit = data.users.find((u) => u.email?.toLowerCase() === wanted)
    if (hit) return hit
    if (data.users.length < 1000) return null
  }
  return null
}

async function seedAdmin(db: SupabaseClient) {
  const email = env('ADMIN_EMAIL', false)
  if (!email) {
    console.log('Admin: ADMIN_EMAIL not set, skipped.')
    return
  }
  let user = await findUserByEmail(db, email)
  if (!user) {
    const password = env('ADMIN_PASSWORD', false)
    if (!password) {
      console.error('ADMIN_PASSWORD is needed to create the admin account.')
      process.exit(1)
    }
    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { role: 'employer', full_name: 'HireAtHome Admin' },
    })
    check('create admin', error)
    user = data.user
  }
  const { error } = await db
    .from('profiles')
    .upsert({ id: user!.id, role: 'admin' }, { onConflict: 'id' })
  check('set admin role', error)
  console.log('Admin: role set to admin for the account in ADMIN_EMAIL.')
}

/**
 * Deletes every sample row, then the sample sign-in accounts (only the
 * service role can delete auth users; the admin panel removes the rows).
 */
async function removeSampleData(db: SupabaseClient) {
  for (const table of ['reviews', 'bookings', 'worker_profiles', 'profiles'] as const) {
    const { error } = await db.from(table).delete().eq('is_sample', true)
    check(`remove sample ${table}`, error)
  }
  let removed = 0
  for (const id of [...SAMPLE_WORKERS, ...SAMPLE_EMPLOYERS].map((p) => p.id)) {
    const { error } = await db.auth.admin.deleteUser(id)
    if (!error) removed++
    else if (!/not.?found/i.test(error.message)) check('delete sample account', error)
  }
  console.log(`Removed all sample rows and ${removed} sample sign-in accounts.`)
}

async function main() {
  const url = env('VITE_SUPABASE_URL')!
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY')!
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

  if (process.argv.includes('--remove')) {
    await removeSampleData(db)
    return
  }

  const counts = { created: 0, existing: 0 }
  for (const w of SAMPLE_WORKERS) {
    counts[await ensureUser(db, { id: w.id, email: w.email, role: 'worker', fullName: w.fullName })]++
  }
  for (const e of SAMPLE_EMPLOYERS) {
    counts[await ensureUser(db, { id: e.id, email: e.email, role: 'employer', fullName: e.fullName })]++
  }
  console.log(`Sample accounts: ${counts.created} created, ${counts.existing} already existed.`)

  // Profiles: name, role and fake phone. Upserts so the script also repairs rows.
  let res = await db.from('profiles').upsert(
    [
      ...SAMPLE_WORKERS.map((w) => ({ id: w.id, full_name: w.fullName, role: 'worker', phone: w.phone, is_sample: true })),
      ...SAMPLE_EMPLOYERS.map((e) => ({ id: e.id, full_name: e.fullName, role: 'employer', is_sample: true })),
    ],
    { onConflict: 'id' },
  )
  check('profiles', res.error)

  res = await db.from('worker_profiles').upsert(
    SAMPLE_WORKERS.map((w) => ({
      id: w.id,
      headline: w.headline,
      bio: w.bio,
      hourly_rate: w.hourlyRate,
      is_available: w.isAvailable,
      service_id: w.serviceId,
      area_id: w.areaId,
      slug: w.slug,
      experience_years: w.experienceYears,
      employment_type: w.employmentType,
      skills: w.skills,
      languages: w.languages,
      shift: w.shift,
      phone_verified: w.phoneVerified,
      is_sample: true,
    })),
    { onConflict: 'id' },
  )
  check('worker_profiles', res.error)

  const workerIds = SAMPLE_WORKERS.map((w) => w.id)
  // Replace service areas and schedules so edits to sampleData.ts are applied.
  res = await db.from('service_areas').delete().in('worker_id', workerIds)
  check('clear service_areas', res.error)
  res = await db.from('service_areas').insert(
    SAMPLE_WORKERS.flatMap((w) => w.serviceAreas.map((s) => ({ worker_id: w.id, area_id: s.areaId, service_id: s.serviceId }))),
  )
  check('service_areas', res.error)

  res = await db.from('availability').delete().in('worker_id', workerIds)
  check('clear availability', res.error)
  res = await db.from('availability').insert(
    SAMPLE_WORKERS.flatMap((w) =>
      w.availability.map((a) => ({ worker_id: w.id, day: a.day, start_time: a.startTime, end_time: a.endTime })),
    ),
  )
  check('availability', res.error)

  const now = Date.now()
  res = await db.from('bookings').upsert(
    SAMPLE_BOOKINGS.map((b) => {
      const worker = SAMPLE_WORKERS.find((w) => w.id === b.workerId)!
      return {
        id: b.id,
        employer_id: b.employerId,
        worker_id: b.workerId,
        status: 'completed',
        service_id: worker.serviceId,
        area_id: worker.areaId,
        scheduled_for: new Date(Math.floor((now - b.daysAgo * DAY_MS) / DAY_MS) * DAY_MS + (b.hour - 5) * 3_600_000).toISOString(),
        duration_hours: b.durationHours,
        created_at: new Date(now - (b.daysAgo + 2) * DAY_MS).toISOString(),
        notes: 'Sample booking.',
        is_sample: true,
      }
    }),
    { onConflict: 'id' },
  )
  check('bookings', res.error)

  res = await db.from('reviews').upsert(
    SAMPLE_REVIEWS.map((r) => ({
      id: r.id,
      booking_id: r.bookingId,
      reviewer_id: r.reviewerId,
      reviewee_id: r.revieweeId,
      rating: r.rating,
      comment: r.comment,
      created_at: r.createdAt,
      tags: r.tags,
      is_sample: true,
    })),
    { onConflict: 'id' },
  )
  check('reviews', res.error)
  console.log(
    `Sample data: ${SAMPLE_WORKERS.length} workers, ${SAMPLE_EMPLOYERS.length} employers, ` +
      `${SAMPLE_BOOKINGS.length} completed bookings, ${SAMPLE_REVIEWS.length} reviews.`,
  )

  await seedAdmin(db)
  console.log('Done. Sample passwords were random and are not stored anywhere; sample accounts are not meant to sign in.')
}

main().catch((err: unknown) => {
  // Print the message only: error objects can include request details.
  console.error('Seed failed:', err instanceof Error ? err.message : String(err))
  process.exit(1)
})

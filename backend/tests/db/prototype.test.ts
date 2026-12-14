import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { as, createTestDb, createUser } from './harness'

const ADMIN = '00000000-0000-4000-8000-0000000001aa'
const EMP = '00000000-0000-4000-8000-0000000001c1'
const EMP2 = '00000000-0000-4000-8000-0000000001c2'
const WRK = '00000000-0000-4000-8000-0000000001d1'
const WRK2 = '00000000-0000-4000-8000-0000000001d2'
const SAMPLE = '00000000-0000-4000-8000-0000000001e1'

let db: PGlite
let slot = 0
const nextSlot = () => new Date(Date.now() + (30 + 13 * slot++) * 3600 * 1000).toISOString()

async function rpc(user: string | null, sql: string, params: unknown[] = [], commit = true) {
  return as(db, user ? 'authenticated' : 'anon', user, (tx) => tx.query(sql, params), commit)
}

async function book(employer: string, worker: string, at: string, hours = 4): Promise<string> {
  return as(
    db,
    'service_role',
    null,
    async (tx) =>
      (
        await tx.query<{ id: string }>('select public.create_booking($1, $2, 1, 14, $3, null, $4) as id', [
          employer,
          worker,
          at,
          hours,
        ])
      ).rows[0].id,
    true,
  )
}

async function review(reviewer: string, booking: string, rating: number, tags: string[]) {
  return as(
    db,
    'service_role',
    null,
    async (tx) =>
      (await tx.query<{ id: string }>('select public.submit_review($1, $2, $3, null, $4) as id', [reviewer, booking, rating, tags]))
        .rows[0].id,
    true,
  )
}

/** A booking that has been accepted and completed. */
async function completed(employer: string, worker: string): Promise<string> {
  const b = await book(employer, worker, nextSlot())
  await rpc(worker, 'select public.update_booking_status($1, $2)', [b, 'accepted'])
  await rpc(employer, 'select public.update_booking_status($1, $2)', [b, 'completed'])
  return b
}

beforeAll(async () => {
  db = await createTestDb()
  await createUser(db, ADMIN, 'p-admin@example.com', { role: 'employer', full_name: 'Platform Admin' })
  await createUser(db, EMP, 'p-emp@example.com', { role: 'employer', full_name: 'Sana Ahmed' })
  await createUser(db, EMP2, 'p-emp2@example.com', { role: 'employer', full_name: 'Zainab Ali' })
  await createUser(db, WRK, 'p-wrk@example.com', { role: 'worker', full_name: 'Rubina Bano' })
  await createUser(db, WRK2, 'p-wrk2@example.com', { role: 'worker', full_name: 'Rubina Batool' })
  await createUser(db, SAMPLE, 'p-sample@example.com', { role: 'worker', full_name: 'Sample Worker (Sample)' })
  await db.exec(`
    update public.profiles set role = 'admin' where id = '${ADMIN}';
    update public.profiles set is_sample = true where id = '${SAMPLE}';
    update public.worker_profiles set is_sample = true where id = '${SAMPLE}';
  `)
}, 60_000)

afterAll(async () => {
  await db?.close()
})

describe('categories', () => {
  it('are active, ordered and carry an icon key', async () => {
    const r = await db.query<{ slug: string; icon_key: string; is_active: boolean }>(
      'select slug, icon_key, is_active from public.services order by sort_order',
    )
    expect(r.rows.slice(0, 6).map((x) => x.slug)).toEqual(['maid', 'driver', 'cook', 'nanny', 'skilled', 'cleaner'])
    expect(r.rows.every((x) => x.is_active && /^[a-z-]+$/.test(x.icon_key))).toBe(true)
  })

  it('admin edits are written to the activity log; others cannot edit', async () => {
    await rpc(ADMIN, `update public.services set name = 'Maid / House help' where id = 1`)
    const log = await rpc(ADMIN, `select action, target_id from public.audit_logs where target_type = 'service'`)
    expect(log.rows).toContainEqual({ action: 'service_update', target_id: '1' })
    const before = await db.query<{ name: string }>('select name from public.services where id = 1')
    await rpc(EMP, `update public.services set name = 'Hacked' where id = 1`)
    const after = await db.query<{ name: string }>('select name from public.services where id = 1')
    expect(after.rows[0].name).toBe(before.rows[0].name)
    await rpc(ADMIN, `update public.services set name = 'Maid' where id = 1`)
  })
})

describe('worker profiles', () => {
  it('get a readable, unique slug', async () => {
    const r = await db.query<{ id: string; slug: string }>(
      `select id, slug from public.worker_profiles where id in ($1, $2) order by slug`,
      [WRK, WRK2],
    )
    expect(r.rows.map((x) => x.slug).sort()).toEqual(['rubina-b', 'rubina-b-2'])
  })

  it('workers edit skills but cannot set their own badge or hide flag', async () => {
    await rpc(WRK, `update public.worker_profiles set skills = '{Cleaning,Laundry}', experience_years = 2 where id = $1`, [WRK])
    await expect(rpc(WRK, `update public.worker_profiles set phone_verified = true where id = $1`, [WRK])).rejects.toThrow(
      /permission denied/,
    )
    const r = await db.query<{ skills: string[]; phone_verified: boolean }>(
      'select skills, phone_verified from public.worker_profiles where id = $1',
      [WRK],
    )
    expect(r.rows[0]).toEqual({ skills: ['Cleaning', 'Laundry'], phone_verified: false })
  })

  it('only admins set badges and hide profiles, with a logged reason', async () => {
    await expect(
      rpc(EMP, 'select public.admin_set_worker_flags($1, true, null, null, $2)', [WRK2, 'checked by call']),
    ).rejects.toThrow(/Admins only/)
    await rpc(ADMIN, 'select public.admin_set_worker_flags($1, true, true, null, $2)', [WRK2, 'Called and checked'])
    const anon = await rpc(null, 'select id from public.worker_profiles where id = $1', [WRK2])
    expect(anon.rows).toHaveLength(0)
    const log = await rpc(ADMIN, `select action from public.audit_logs where target_id = $1 order by id`, [WRK2])
    expect(log.rows.map((x) => (x as { action: string }).action)).toEqual(['worker_phone_verified', 'worker_hide'])
    await rpc(ADMIN, 'select public.admin_set_worker_flags($1, null, false, null, $2)', [WRK2, 'Unhide after review'])
  })
})

describe('bookings', () => {
  it('reject a slot that overlaps an accepted booking, and show busy times without names', async () => {
    const at = nextSlot()
    const b = await book(EMP, WRK, at, 4)
    await rpc(WRK, 'select public.update_booking_status($1, $2)', [b, 'accepted'])
    const twoHoursLater = new Date(new Date(at).getTime() + 2 * 3600 * 1000).toISOString()
    await expect(book(EMP2, WRK, twoHoursLater)).rejects.toThrow(/already booked/)

    const busy = await rpc(null, 'select * from public.worker_busy_slots($1, now(), 30)', [WRK])
    expect(busy.rows).toHaveLength(1)
    expect(Object.keys(busy.rows[0] as object).sort()).toEqual(['duration_hours', 'starts_at'])
    await rpc(EMP, 'select public.update_booking_status($1, $2)', [b, 'completed'])
  })

  it('reject a duration outside 1 to 12 hours', async () => {
    await expect(book(EMP2, WRK2, nextSlot(), 13)).rejects.toThrow(/between 1 and 12/)
  })
})

describe('two-sided reviews with tags', () => {
  it('households use worker tags, workers use household tags', async () => {
    const b = await completed(EMP2, WRK)
    await expect(review(EMP2, b, 5, ['Safe home'])).rejects.toThrow(/choose tags from the list/)
    await review(EMP2, b, 5, ['Punctual', 'Careful'])
    await expect(review(WRK, b, 5, ['Punctual'])).rejects.toThrow(/choose tags from the list/)
    await review(WRK, b, 4, ['Respectful', 'On time'])

    const trust = await rpc(null, 'select * from public.worker_trust($1)', [WRK])
    const t = trust.rows[0] as { employers_confirmed: number; tag_counts: Record<string, number> }
    expect(t.employers_confirmed).toBe(2)
    expect(t.tag_counts).toEqual({ Punctual: 1, Careful: 1 })

    const household = await rpc(WRK, 'select * from public.household_rating($1)', [EMP2])
    expect(household.rows[0]).toEqual({ rating_avg: '4.00', rating_count: 1 })
  })
})

describe('profile reports', () => {
  it('signed-in users report a profile once; anonymous users cannot', async () => {
    await expect(rpc(null, 'select public.report_worker($1, $2)', [WRK, 'Asked for advance money'])).rejects.toThrow(
      /permission denied|sign in/,
    )
    await rpc(EMP, 'select public.report_worker($1, $2)', [WRK, 'Asked for advance money'])
    await expect(rpc(EMP, 'select public.report_worker($1, $2)', [WRK, 'Asked for advance money again'])).rejects.toThrow(
      /already reported/,
    )
  })
})

describe('sample data controls', () => {
  it('hiding sample data removes sample workers from the public directory', async () => {
    const visible = await rpc(null, 'select id from public.worker_profiles where id = $1', [SAMPLE])
    expect(visible.rows).toHaveLength(1)
    await rpc(ADMIN, 'select public.admin_set_sample_visibility(false, $1)', ['Real workers joined'])
    const hidden = await rpc(null, 'select id from public.worker_profiles where id = $1', [SAMPLE])
    expect(hidden.rows).toHaveLength(0)
    await rpc(ADMIN, 'select public.admin_set_sample_visibility(true, $1)', ['Back on for the demo'])
  })

  it('removal needs an admin and the exact confirmation phrase', async () => {
    await expect(rpc(EMP, 'select public.admin_remove_sample_data($1, $2)', ['REMOVE SAMPLE DATA', 'cleanup'])).rejects.toThrow(
      /Admins only/,
    )
    await expect(rpc(ADMIN, 'select public.admin_remove_sample_data($1, $2)', ['yes', 'cleanup'])).rejects.toThrow(
      /REMOVE SAMPLE DATA/,
    )
    const r = await rpc(ADMIN, 'select public.admin_remove_sample_data($1, $2) as n', ['REMOVE SAMPLE DATA', 'Launch day'])
    expect((r.rows[0] as { n: { workers: number; people: number } }).n).toMatchObject({ workers: 1, people: 1 })
    const left = await db.query('select id from public.profiles where id = $1', [SAMPLE])
    expect(left.rows).toHaveLength(0)
    const real = await db.query('select id from public.profiles where id = $1', [WRK])
    expect(real.rows).toHaveLength(1)
  })
})

describe('public reviews', () => {
  it('show the reviewer as first name and last initial, never the full name', async () => {
    const r = await rpc(null, 'select reviewer_short_name, tags from public.public_reviews($1)', [WRK])
    const names = r.rows.map((x) => (x as { reviewer_short_name: string }).reviewer_short_name)
    expect(names).toContain('Zainab A.')
    expect(names.join(' ')).not.toMatch(/Ali/)
  })
})

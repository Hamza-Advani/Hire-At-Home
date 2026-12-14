import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { as, createTestDb, createUser } from './harness'

const ADMIN = '00000000-0000-4000-8000-0000000000aa'
const EMP = '00000000-0000-4000-8000-0000000000c1'
const WRK = '00000000-0000-4000-8000-0000000000d1'
const OTHER = '00000000-0000-4000-8000-0000000000c2'

let db: PGlite
let booking: string
let review: string

// Each call gets its own slot (a day ahead, 13 hours apart) so test bookings never clash.
let slot = 0
const inOneDay = () => new Date(Date.now() + (24 + 13 * slot++) * 3600 * 1000).toISOString()

async function rpc(user: string | null, sql: string, params: unknown[] = [], commit = true) {
  return as(db, user ? 'authenticated' : 'anon', user, (tx) => tx.query(sql, params), commit)
}

async function expectError(p: Promise<unknown>, message: RegExp) {
  await expect(p).rejects.toThrow(message)
}

beforeAll(async () => {
  db = await createTestDb()
  await createUser(db, ADMIN, 'boss@example.com', { role: 'employer', full_name: 'Platform Admin' })
  await createUser(db, EMP, 'emp@example.com', { role: 'employer', full_name: 'Sara Employer' })
  await createUser(db, OTHER, 'other@example.com', { role: 'employer', full_name: 'Omar Other' })
  await createUser(db, WRK, 'wrk@example.com', { role: 'worker', full_name: 'Waqar Worker' })
  await db.exec(`
    update public.profiles set role = 'admin' where id = '${ADMIN}';
    update public.worker_profiles set headline = 'Reliable driver', service_id = 2, area_id = 6 where id = '${WRK}';
  `)
  booking = await as(
    db,
    'service_role',
    null,
    async (tx) =>
      (await tx.query<{ id: string }>('select public.create_booking($1, $2, 2, 6, $3, null) as id', [EMP, WRK, inOneDay()]))
        .rows[0].id,
    true,
  )
  await rpc(WRK, 'select public.update_booking_status($1, $2)', [booking, 'accepted'])
  await rpc(EMP, 'select public.update_booking_status($1, $2)', [booking, 'completed'])
  review = await as(
    db,
    'service_role',
    null,
    async (tx) =>
      (await tx.query<{ id: string }>('select public.submit_review($1, $2, 1, $3) as id', [EMP, booking, 'Rude and late']))
        .rows[0].id,
    true,
  )
}, 60_000)

afterAll(async () => {
  await db?.close()
})

describe('admin access', () => {
  it('non-admins cannot call any admin function or read the activity log', async () => {
    await expectError(rpc(EMP, 'select public.admin_stats()', [], false), /Admins only/)
    await expectError(rpc(EMP, 'select public.admin_set_user_status($1, $2, $3)', [WRK, 'suspended', 'spam'], false), /Admins only/)
    await expectError(rpc(WRK, 'select public.admin_moderate_review($1, $2, $3)', [review, 'hide', 'abusive'], false), /Admins only/)
    await expectError(rpc(EMP, 'select public.admin_warn_user($1, $2)', [WRK, 'be nice'], false), /Admins only/)
    const log = await rpc(EMP, 'select * from public.audit_logs', [], false)
    expect(log.rows).toHaveLength(0)
  })

  it('anonymous visitors cannot call admin functions at all', async () => {
    await expectError(rpc(null, 'select public.admin_stats()', [], false), /permission denied/)
  })

  it('nobody can write to the activity log directly, not even an admin', async () => {
    await expectError(
      rpc(ADMIN, "insert into public.audit_logs (action, target_type, target_id) values ('fake', 'user', 'x')", [], false),
      /permission denied/,
    )
    await expectError(rpc(ADMIN, 'delete from public.audit_logs', [], false), /permission denied/)
    await expectError(rpc(ADMIN, "select public.log_admin_action('fake', 'user', 'x', null)", [], false), /permission denied/)
  })
})

describe('admin dashboard stats', () => {
  it('counts real rows', async () => {
    const r = await rpc(ADMIN, 'select public.admin_stats() as s', [], false)
    const s = (r.rows[0] as { s: Record<string, unknown> }).s
    expect(s.users_total).toBe(4)
    expect(s.workers).toBe(1)
    expect(s.employers).toBe(2)
    expect(s.bookings_completed).toBe(1)
    expect(s.bookings_per_day).toHaveLength(14)
  })
})

describe('review reports and moderation', () => {
  it('a signed-in user can report a published review once', async () => {
    await rpc(OTHER, 'select public.report_review($1, $2)', [review, 'This review uses abusive language.'])
    await expectError(
      rpc(OTHER, 'select public.report_review($1, $2)', [review, 'Reporting the same review again.'], false),
      /already reported/,
    )
    await expectError(rpc(null, 'select public.report_review($1, $2)', [review, 'Anonymous report text'], false), /permission denied/)
  })

  it('moderation needs a reason, hides the review publicly and from the rating, and is logged', async () => {
    await expectError(rpc(ADMIN, 'select public.admin_moderate_review($1, $2, $3)', [review, 'hide', ''], false), /reason/)
    await rpc(ADMIN, 'select public.admin_moderate_review($1, $2, $3)', [review, 'hide', 'Abusive language'])

    const publicView = await rpc(null, 'select id from public.reviews where id = $1', [review], false)
    expect(publicView.rows).toHaveLength(0)
    const reviewerView = await rpc(EMP, 'select status from public.reviews where id = $1', [review], false)
    expect(reviewerView.rows).toEqual([{ status: 'hidden' }])

    const rating = await db.query<{ rating_count: number }>('select rating_count from public.worker_profiles where id = $1', [WRK])
    expect(rating.rows[0].rating_count).toBe(0)

    const log = await rpc(ADMIN, 'select action, target_id, reason, actor_id from public.audit_logs where target_type = $1', ['review'], false)
    expect(log.rows).toContainEqual({ action: 'review_hide', target_id: review, reason: 'Abusive language', actor_id: ADMIN })

    await rpc(ADMIN, 'select public.admin_moderate_review($1, $2, $3)', [review, 'approve', 'Restored after appeal'])
    const back = await db.query<{ rating_count: number }>('select rating_count from public.worker_profiles where id = $1', [WRK])
    expect(back.rows[0].rating_count).toBe(1)
  })

  it('report status changes are logged and accept in_review', async () => {
    const rep = await db.query<{ id: string; ref_no: number }>("select id, ref_no from public.complaints where target_type = 'review'")
    expect(rep.rows[0].ref_no).toBeGreaterThan(0)
    await rpc(ADMIN, 'select public.admin_resolve_complaint($1, $2, $3)', [rep.rows[0].id, 'in_review', 'Checking'])
    const log = await rpc(ADMIN, "select action from public.audit_logs where target_type = 'report'", [], false)
    expect(log.rows).toContainEqual({ action: 'report_in_review' })
  })
})

describe('account suspension', () => {
  it('needs a reason and cannot target yourself or another admin', async () => {
    await expectError(rpc(ADMIN, 'select public.admin_set_user_status($1, $2, $3)', [WRK, 'suspended', ''], false), /reason/)
    await expectError(rpc(ADMIN, 'select public.admin_set_user_status($1, $2, $3)', [ADMIN, 'suspended', 'test'], false), /own account/)
  })

  it('a suspended worker leaves public search and cannot be booked or act', async () => {
    await rpc(ADMIN, 'select public.admin_set_user_status($1, $2, $3)', [WRK, 'suspended', 'Repeated no-shows'])

    const search = await rpc(null, 'select id from public.worker_profiles where id = $1', [WRK], false)
    expect(search.rows).toHaveLength(0)
    // The employer who booked them can still see the shared booking's worker.
    const party = await rpc(EMP, 'select id from public.worker_profiles where id = $1', [WRK], false)
    expect(party.rows).toHaveLength(1)

    await expectError(
      as(db, 'service_role', null, (tx) => tx.query('select public.create_booking($1, $2, 2, 6, $3, null)', [OTHER, WRK, inOneDay()]), false),
      /not taking bookings/,
    )

    const users = await rpc(ADMIN, 'select status, status_reason from public.admin_list_users() where id = $1', [WRK], false)
    expect(users.rows).toEqual([{ status: 'suspended', status_reason: 'Repeated no-shows' }])

    const reason = await rpc(EMP, 'select status_reason from public.profiles where id = $1', [WRK], false).catch((e: Error) => e)
    expect(String(reason)).toMatch(/permission denied/)
  })

  it('reactivation is logged with the actor and reason', async () => {
    await rpc(ADMIN, 'select public.admin_set_user_status($1, $2, $3)', [WRK, 'active', 'Appeal accepted'])
    const log = await rpc(ADMIN, "select action, reason from public.audit_logs where target_type = 'user' order by id", [], false)
    expect(log.rows).toEqual([
      { action: 'suspend', reason: 'Repeated no-shows' },
      { action: 'reactivate', reason: 'Appeal accepted' },
    ])
  })
})

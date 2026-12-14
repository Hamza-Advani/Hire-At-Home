import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from '../helpers'
import { SERVICES } from '../../../src/data/services'
import { MOCK_URL, mockBackend, signInAs, type MockUser } from './mockBackend'

const SERVICE_ROWS = SERVICES.map((x) => ({
  id: x.id, name: x.name, slug: x.slug, description: x.description ?? null,
  icon_key: x.iconKey, is_active: true, sort_order: x.sortOrder,
}))

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, 'Mocked-backend specs run only against the local :4174 build')
test.use({ baseURL: MOCK_URL })

const ADMIN: MockUser = { id: '00000000-0000-4000-8000-0000000000aa', email: 'admin@test.local', fullName: 'Test Admin', role: 'admin' }
const EMPLOYER: MockUser = { id: '00000000-0000-4000-8000-0000000000c1', email: 'emp@test.local', fullName: 'Sara Employer', role: 'employer' }
const WORKER_ID = '00000000-0000-4000-8000-0000000000d1'
const REVIEW_ID = '00000000-0000-4000-8000-00000000e001'
const REPORT_ID = '00000000-0000-4000-8000-00000000f001'

const days = Array.from({ length: 14 }, (_, i) => ({ day: `2026-12-${String(i + 1).padStart(2, '0')}`, count: i % 4 }))
const STATS = {
  users_total: 12, employers: 7, workers: 4, suspended: 1, new_users_today: 2,
  bookings_total: 9, bookings_requested: 3, bookings_completed: 4, bookings_this_week: 5,
  open_reports: 1, reviews_to_moderate: 1, reports_over_48h: 0, hidden_reviews: 0, bookings_per_day: days,
}
const USERS = [
  { id: ADMIN.id, email: ADMIN.email, full_name: ADMIN.fullName, role: 'admin', status: 'active', status_reason: null, created_at: '2026-12-01T00:00:00Z', bookings_count: 0, reports_against: 0 },
  { id: WORKER_ID, email: 'wrk@test.local', full_name: 'Waqar Worker', role: 'worker', status: 'active', status_reason: null, created_at: '2026-12-02T00:00:00Z', bookings_count: 3, reports_against: 1 },
  { id: EMPLOYER.id, email: EMPLOYER.email, full_name: EMPLOYER.fullName, role: 'employer', status: 'active', status_reason: null, created_at: '2026-12-03T00:00:00Z', bookings_count: 2, reports_against: 0 },
]
const REVIEW = {
  id: REVIEW_ID, booking_id: null, rating: 1, comment: 'Rude and late, avoid.', status: 'published', created_at: '2026-12-05T00:00:00Z',
  reviewer_id: EMPLOYER.id, reviewee_id: WORKER_ID, reviewer: { full_name: EMPLOYER.fullName }, reviewee: { full_name: 'Waqar Worker' },
}
const REPORT = {
  id: REPORT_ID, ref_no: 204, reporter_id: WORKER_ID, booking_id: null, target_type: 'review', target_id: REVIEW_ID,
  subject: 'Review reported', message: 'This review uses abusive language about me.', status: 'open', admin_note: null,
  created_at: '2026-12-06T00:00:00Z', resolved_at: null,
}

async function setupAdmin(page: import('@playwright/test').Page) {
  await signInAs(page, ADMIN)
  return mockBackend(page, ADMIN, {
    tables: {
      complaints: [REPORT],
      reviews: [REVIEW],
      bookings: [],
      services: SERVICE_ROWS,
      worker_profiles: [
        {
          id: WORKER_ID, slug: 'waqar-w', service_id: 2, area_id: 6, rating_avg: 4.2, rating_count: 6,
          phone_verified: false, is_hidden: false, is_sample: false, profile: { full_name: 'Waqar Worker' },
        },
      ],
      audit_logs: [
        { id: 1, actor_id: ADMIN.id, action: 'suspend', target_type: 'user', target_id: WORKER_ID, reason: 'Repeated no-shows', created_at: '2026-12-07T10:00:00Z', actor: { full_name: ADMIN.fullName } },
      ],
    },
    rpcs: {
      admin_stats: () => STATS,
      admin_sample_stats: () => ({
        show_sample_data: true, sample_workers: 60, sample_people: 72, sample_bookings: 70, sample_reviews: 80,
      }),
      admin_set_worker_flags: () => undefined,
      admin_set_sample_visibility: () => undefined,
      admin_remove_sample_data: (a) => {
        if (a.p_confirm !== 'REMOVE SAMPLE DATA') throw new Error('Type REMOVE SAMPLE DATA to confirm.')
        return { workers: 60, people: 72, bookings: 70, reviews: 80 }
      },
      admin_list_users: () => USERS,
      admin_moderate_review: (a) => {
        if (!a.p_reason || String(a.p_reason).length < 3) throw new Error('Please give a short reason (at least 3 characters).')
        return undefined
      },
    },
  })
}

test('admin dashboard shows real KPI tiles, chart and needs-attention panel', async ({ page }) => {
  const errors = trackConsoleErrors(page)
  await setupAdmin(page)
  await page.goto('/admin')
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible()
  const kpis = page.getByTestId('admin-kpis')
  await expect(kpis.getByText('New users today')).toBeVisible()
  await expect(kpis.getByRole('link', { name: /1\s*Open reports/ })).toBeVisible()
  await expect(kpis.getByRole('link', { name: /5\s*Bookings this week/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /Bookings per day/ })).toBeVisible()
  await expect(page.getByRole('link', { name: '3 bookings waiting for a worker' })).toBeVisible()
  await expect(page.getByRole('link', { name: '1 suspended account' })).toBeVisible()
  // Sidebar (desktop) or tab row (phone) links to every admin section.
  for (const name of [
    'Overview', 'Users', 'Workers', 'Bookings', 'Reviews', 'Reports', 'Categories and areas', 'Sample data', 'Activity log',
  ]) {
    await expect(page.getByRole('navigation', { name: 'Admin sections' }).getByRole('link', { name })).toBeVisible()
  }
  expect(errors).toEqual([])
})

test('reports queue: open a report, read the review in full, hide it with a reason', async ({ page }) => {
  const calls = await setupAdmin(page)
  await page.goto('/admin/moderation')
  await expect(page.getByRole('heading', { name: 'Reports queue' })).toBeVisible()
  await page.getByRole('button', { name: 'R-204' }).click()
  const detail = page.getByTestId('report-detail')
  await expect(detail.getByText('This review uses abusive language about me.')).toBeVisible()
  await expect(detail.getByText('Rude and late, avoid.')).toBeVisible()

  // A reason is required before any action.
  await detail.getByRole('button', { name: 'Hide review' }).click()
  await expect(detail.getByText('Please give a short reason')).toBeVisible()
  expect(calls.find((c) => c.fn === 'admin_moderate_review')).toBeUndefined()

  await detail.getByLabel('Reason (saved to the activity log)').fill('Abusive language')
  await detail.getByRole('button', { name: 'Hide review' }).click()
  await expect(page.getByText('Hide review: done.')).toBeVisible()
  expect(calls).toContainEqual({ fn: 'admin_moderate_review', args: { p_review: REVIEW_ID, p_action: 'hide', p_reason: 'Abusive language' } })
})

test('users: search, filter and suspend with a reason', async ({ page }) => {
  const calls = await setupAdmin(page)
  await page.goto('/admin/users')
  await expect(page.getByText('3 of 3 users')).toBeVisible()
  await page.getByLabel('Role').selectOption('worker')
  await expect(page.getByText('1 of 3 users')).toBeVisible()
  await page.getByLabel('Role').selectOption('')
  await page.getByLabel('Search by name or email').fill('waqar')
  await page.getByRole('button', { name: 'Waqar Worker' }).click()
  const detail = page.getByTestId('user-detail')
  await expect(detail.getByText('wrk@test.local')).toBeVisible()
  await detail.getByLabel('Reason (saved to the activity log)').fill('Repeated no-shows')
  await detail.getByRole('button', { name: 'Suspend account' }).click()
  await expect(page.getByText('Suspend account: done.')).toBeVisible()
  expect(calls).toContainEqual({ fn: 'admin_set_user_status', args: { p_user: WORKER_ID, p_status: 'suspended', p_reason: 'Repeated no-shows' } })
})

test('admins cannot change their own role or status from the UI', async ({ page }) => {
  await setupAdmin(page)
  await page.goto('/admin/users')
  await page.getByRole('button', { name: 'Test Admin' }).click()
  const detail = page.getByTestId('user-detail')
  await expect(detail.getByLabel('Role')).toBeDisabled()
  await expect(detail.getByRole('button', { name: 'Suspend account' })).toHaveCount(0)
})

test('activity log lists actor, action, target and reason', async ({ page }) => {
  await setupAdmin(page)
  await page.goto('/admin/activity')
  const table = page.getByTestId('activity-table')
  await expect(table.getByText('Suspended account')).toBeVisible()
  await expect(table.getByText('Test Admin')).toBeVisible()
  await expect(table.getByText('Repeated no-shows')).toBeVisible()
})

test('a signed-in employer gets 403 on every admin route and no admin data is requested', async ({ page }) => {
  await signInAs(page, EMPLOYER)
  const calls = await mockBackend(page, EMPLOYER, { rpcs: { admin_stats: () => STATS } })
  for (const path of [
    '/admin', '/admin/users', '/admin/workers', '/admin/moderation', '/admin/categories', '/admin/sample-data', '/admin/activity',
  ]) {
    await page.goto(path)
    await expect(page.getByTestId('forbidden')).toBeVisible()
  }
  await expect(page.getByTestId('admin-console')).toHaveCount(0)
  expect(calls.filter((c) => c.fn.startsWith('admin_'))).toEqual([])
})

test('workers: give the Phone verified badge with a reason', async ({ page }) => {
  const calls = await setupAdmin(page)
  await page.goto('/admin/workers')
  await page.getByRole('button', { name: 'Manage Waqar Worker' }).click()
  const panel = page.getByTestId('manage-worker')
  await panel.getByLabel('Reason (saved to the activity log)').fill('Called the number on 14 Dec, it is hers')
  await panel.getByRole('button', { name: 'Give Phone verified badge' }).click()
  await expect.poll(() => calls.find((c) => c.fn === 'admin_set_worker_flags')?.args).toEqual({
    p_worker: WORKER_ID,
    p_phone_verified: true,
    p_hidden: null,
    p_is_sample: null,
    p_reason: 'Called the number on 14 Dec, it is hers',
  })
})

test('categories: an admin renames a category, changes its icon and hides it', async ({ page }) => {
  await setupAdmin(page)
  await page.goto('/admin/categories')
  await expect(page.getByRole('heading', { level: 1, name: 'Categories and areas' })).toBeVisible()
  const row = page.getByRole('form', { name: 'Edit Gardener' })
  await expect(row.getByRole('button', { name: 'Save' })).toBeDisabled()
  await row.getByLabel('Name').fill('Gardener and plants')
  await row.getByLabel('Icon').selectOption('leaf')
  await row.getByLabel('Shown').uncheck()
  const patch = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().includes('/rest/v1/services'))
  await row.getByRole('button', { name: 'Save' }).click()
  const req = await patch
  expect(req.url()).toContain('id=eq.7')
  expect(req.postDataJSON()).toEqual({ name: 'Gardener and plants', icon_key: 'leaf', is_active: false, sort_order: 7 })
  await expect(page.getByText('Saved Gardener and plants.')).toBeVisible()
})

test('sample data: counts, hide, and removal only after typing the phrase', async ({ page }) => {
  const calls = await setupAdmin(page)
  await page.goto('/admin/sample-data')
  await expect(page.getByTestId('sample-stats')).toContainText('60')
  await expect(page.getByTestId('sample-visibility')).toContainText('shown')

  const remove = page.getByRole('button', { name: 'Remove all sample data' })
  await expect(remove).toBeDisabled()
  await page.getByLabel(/Type REMOVE SAMPLE DATA to confirm/).fill('remove sample data')
  await expect(remove).toBeDisabled()
  await page.getByLabel(/Type REMOVE SAMPLE DATA to confirm/).fill('REMOVE SAMPLE DATA')
  await page.getByLabel('Reason (saved to the activity log)', { exact: true }).last().fill('Real workers have joined')
  page.once('dialog', (d) => d.accept())
  await remove.click()
  await expect(page.getByText('Removed 60 workers, 72 accounts, 70 bookings and 80 reviews.')).toBeVisible()
  expect(calls.find((c) => c.fn === 'admin_remove_sample_data')?.args).toEqual({
    p_confirm: 'REMOVE SAMPLE DATA',
    p_reason: 'Real workers have joined',
  })
})

import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from '../helpers'
import { MOCK_URL, mockBackend, signInAs, type MockUser } from './mockBackend'

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, 'Mocked-backend specs run only against the local :4174 build')
test.use({ baseURL: MOCK_URL })

const HOUSEHOLD: MockUser = {
  id: '00000000-0000-4000-8000-0000000000c1',
  email: 'home@test.local',
  fullName: 'Sara Household',
  role: 'employer',
}
const WORKER: MockUser = {
  id: '00000000-0000-4000-8000-0000000000d1',
  email: 'wrk@test.local',
  fullName: 'Rubina Bano',
  role: 'worker',
}
const inDays = (d: number, hourUtc = 4) => {
  const t = new Date(Date.now() + d * 24 * 3600 * 1000)
  t.setUTCHours(hourUtc, 0, 0, 0)
  return t.toISOString()
}
const booking = (id: string, status: string, scheduled: string, extra: Record<string, unknown> = {}) => ({
  id: `00000000-0000-4000-8000-00000000b00${id}`,
  employer_id: HOUSEHOLD.id,
  worker_id: WORKER.id,
  status,
  scheduled_for: scheduled,
  notes: null,
  service_id: 4,
  area_id: 6,
  created_at: '2026-12-10T00:00:00Z',
  is_sample: false,
  duration_hours: 3,
  employer: { full_name: HOUSEHOLD.fullName },
  worker: { slug: 'rubina-b', profile: { full_name: WORKER.fullName } },
  ...extra,
})
const BOOKINGS = [
  booking('1', 'requested', inDays(3)),
  booking('2', 'accepted', inDays(2)),
  booking('3', 'completed', inDays(-5)),
]

test('household dashboard: tabs, masked contact, unlocked call and calendar, tagged review', async ({ page }) => {
  const errors = trackConsoleErrors(page)
  await signInAs(page, HOUSEHOLD)
  const calls = await mockBackend(page, HOUSEHOLD, {
    tables: { bookings: BOOKINGS, reviews: [], favourites: [], hiring_history: [], worker_profiles: [] },
    rpcs: {
      booking_contact_phone: () => '03001234567',
      household_rating: () => [{ rating_avg: 4.5, rating_count: 2 }],
      worker_trust: () => [],
    },
    functions: { 'turnstile-verify': () => ({ ok: true }) },
  })
  await page.goto('/dashboard')

  await expect(page.getByTestId('dashboard-stats')).toContainText('Pending requests')
  await expect(page.getByTestId('my-household-rating')).toContainText('4.5★ (2 reviews)')
  const rows = page.getByTestId('booking-row')
  await expect(rows).toHaveCount(3)
  await page.getByRole('tab', { name: 'Past' }).click()
  await expect(rows).toHaveCount(1)
  await page.getByRole('tab', { name: 'Upcoming' }).click()
  await expect(rows).toHaveCount(2)
  // The pending request keeps the number masked.
  await expect(rows.filter({ hasText: 'Pending' }).getByRole('img', { name: 'Phone number hidden' })).toHaveText(
    '03•• ••• ••••',
  )

  // Accepted: Details unlocks the number with Call and Message, and a calendar file.
  await rows.filter({ hasText: 'Accepted' }).getByRole('button', { name: 'Details' }).click()
  await page.getByRole('button', { name: 'Show number' }).click()
  await expect(page.getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:+923001234567')
  await expect(page.getByRole('link', { name: 'Message' })).toHaveAttribute('href', 'sms:+923001234567')
  const cal = page.getByRole('link', { name: /Add to calendar/ })
  await expect(cal).toHaveAttribute('href', /^data:text\/calendar/)
  expect(calls.some((c) => c.fn === 'booking_contact_phone')).toBe(true)

  // Completed: Review opens the form with the household's tags.
  await page.getByRole('tab', { name: 'Past' }).click()
  await rows.first().getByRole('button', { name: 'Review' }).click()
  const form = page.getByRole('form', { name: 'Review the worker' })
  await form.getByRole('radio', { name: '5 stars' }).check()
  for (const t of ['Punctual', 'Careful', 'Clean work', 'Friendly']) await expect(form.getByLabel(t)).toBeVisible()
  await expect(form.getByLabel('Safe home')).toHaveCount(0)
  await form.getByLabel('Punctual').check()
  await form.getByLabel('Clean work').check()
  await expect
    .poll(() => form.locator('input[name="cf-turnstile-response"]').inputValue().catch(() => ''), { timeout: 15_000 })
    .not.toBe('')
  await form.getByRole('button', { name: 'Submit review' }).click()
  await expect.poll(() => calls.some((c) => c.fn === 'fn:turnstile-verify')).toBe(true)
  const sent = calls.find((c) => c.fn === 'fn:turnstile-verify')!.args as {
    action: string
    payload: { tags: string[]; rating: number; bookingId: string }
  }
  expect(sent.action).toBe('review')
  expect(sent.payload).toMatchObject({ rating: 5, tags: ['Punctual', 'Clean work'], bookingId: BOOKINGS[2].id })
  await expect(page.getByRole('heading', { name: 'Who sees phone numbers' })).toBeVisible()
  expect(errors).toEqual([])
})

test('worker requests page: new count, household rating, accept, next job and week grid', async ({ page }) => {
  const errors = trackConsoleErrors(page)
  await signInAs(page, WORKER)
  const calls = await mockBackend(page, WORKER, {
    tables: {
      bookings: BOOKINGS,
      reviews: [],
      worker_profiles: [
        {
          id: WORKER.id,
          headline: 'Cook for families',
          bio: '',
          hourly_rate: 600,
          is_available: true,
          service_id: 4,
          area_id: 6,
          rating_avg: 4.7,
          rating_count: 9,
          slug: 'rubina-b',
        },
      ],
      availability: [
        { id: '00000000-0000-4000-8000-00000000a001', worker_id: WORKER.id, day: 1, start_time: '09:00:00', end_time: '13:00:00' },
      ],
      service_areas: [],
    },
    rpcs: {
      household_rating: () => [{ rating_avg: 4, rating_count: 3 }],
      update_booking_status: () => undefined,
    },
  })
  await page.goto('/worker/requests')

  await expect(page.getByText('1 new', { exact: true })).toBeVisible()
  await expect(page.getByTestId('dashboard-stats')).toContainText('4.7★')
  await expect(page.getByTestId('household-rating')).toHaveText('Household rating: 4.0★ from 3 workers')
  await expect(page.getByTestId('next-job')).toContainText('3 hours')
  await expect(page.getByTestId('week-grid').getByRole('listitem')).toHaveCount(7)
  await expect(page.getByTestId('week-grid').getByRole('listitem').first()).toContainText('9:00 am')

  const request = page.getByTestId('booking-card').filter({ hasText: 'Pending' })
  await expect(request.getByRole('button', { name: 'Decline' })).toHaveClass(/btn-decline/)
  await request.getByRole('button', { name: 'Accept' }).click()
  await expect
    .poll(() => calls.find((c) => c.fn === 'update_booking_status')?.args)
    .toEqual({ p_booking: BOOKINGS[0].id, p_status: 'accepted' })
  expect(errors).toEqual([])
})

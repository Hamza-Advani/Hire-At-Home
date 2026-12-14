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
const WORKER_ID = '00000000-0000-4000-8000-0000000000d1'
// Works every day 09:00 to 17:00, so the next days always have open slots.
const AVAILABILITY = Array.from({ length: 7 }, (_, day) => ({
  id: `00000000-0000-4000-8000-00000000a00${day}`,
  worker_id: WORKER_ID,
  day,
  start_time: '09:00:00',
  end_time: '17:00:00',
}))
const WORKER_ROW = {
  id: WORKER_ID,
  headline: 'Careful cleaner for flats and houses',
  bio: null,
  hourly_rate: 500,
  is_available: true,
  rating_avg: 4.6,
  rating_count: 5,
  is_sample: false,
  service_id: 1,
  area_id: 6,
  slug: 'rubina-b',
  experience_years: 6,
  employment_type: 'part_time',
  skills: ['Deep cleaning'],
  languages: ['Urdu'],
  shift: 'Mornings',
  phone_verified: true,
  profile: { full_name: 'Rubina Bano' },
  service_areas: [],
  availability: AVAILABILITY.map((a) => ({ day: a.day })),
}

/** Tomorrow in Karachi, YYYY-MM-DD. */
function tomorrowKarachi(): string {
  return new Date(Date.now() + 24 * 3600 * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' })
}

test('household books in three steps; a booked slot is struck out and the request carries the duration', async ({
  page,
}) => {
  const errors = trackConsoleErrors(page)
  const tomorrow = tomorrowKarachi()
  await signInAs(page, HOUSEHOLD)
  const calls = await mockBackend(page, HOUSEHOLD, {
    tables: { worker_profiles: [WORKER_ROW], availability: AVAILABILITY },
    rpcs: {
      public_reviews: () => [],
      worker_trust: () => [],
      // Someone already booked 12:00 to 14:00 tomorrow (07:00 UTC).
      worker_busy_slots: () => [{ starts_at: `${tomorrow}T07:00:00+00:00`, duration_hours: 2 }],
    },
    functions: { 'turnstile-verify': () => ({ ok: true, id: '00000000-0000-4000-8000-00000000b001' }) },
  })

  await page.goto(`/book/${WORKER_ID}`)
  await expect(page.getByRole('list', { name: 'Booking steps' }).getByRole('listitem').first()).toHaveAttribute(
    'aria-current',
    'step',
  )

  // Step 1: 3 hours, tomorrow. 10:00 to 13:00 overlaps the booking, so it is disabled.
  await page.getByLabel('Duration').selectOption('3')
  const day = Number(tomorrow.slice(8))
  await page.getByTestId('booking-step-time').getByRole('button', { name: new RegExp(` ${day} `) }).click()
  await expect(page.getByRole('button', { name: '10:00 am, already booked' })).toBeDisabled()
  await page.getByRole('button', { name: '9:00 am', exact: true }).click()
  await page.getByRole('button', { name: 'Continue' }).click()

  // Step 2: summary, message and the address note.
  const form = page.getByTestId('booking-form')
  await expect(form.getByRole('definition').filter({ hasText: '3 hours' })).toBeVisible()
  await expect(form.getByText('Rs 1,500')).toBeVisible()
  await expect(page.getByTestId('address-note')).toContainText('do not type them here')
  await form.getByLabel('Message to the worker (optional)').fill('Two rooms and the kitchen.')
  // Cloudflare's always-pass test key fills the token shortly after rendering.
  await expect
    .poll(() => form.locator('input[name="cf-turnstile-response"]').inputValue().catch(() => ''), { timeout: 15_000 })
    .not.toBe('')
  await form.getByRole('button', { name: 'Send booking request' }).click()

  // Step 3: timeline with Requested as the current step.
  await expect(page.getByRole('heading', { name: 'Request sent' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Booking progress' }).locator('[aria-current="step"]')).toContainText(
    'Requested',
  )
  const sent = calls.find((c) => c.fn === 'fn:turnstile-verify')
  expect(sent).toBeDefined()
  const args = sent!.args as { action: string; payload: Record<string, unknown> }
  const payload = args.payload
  expect(args.action).toBe('booking')
  expect(payload.durationHours).toBe(3)
  expect(payload.workerId).toBe(WORKER_ID)
  expect(payload.scheduledFor).toBe(new Date(`${tomorrow}T09:00:00+05:00`).toISOString())
  expect(errors).toEqual([])
})

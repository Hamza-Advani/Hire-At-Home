import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from './helpers'

const SAMPLE_COOK = '5a3e0000-0000-4000-8000-000000000001'

test.describe('booking request', () => {
  test('step 1 offers open days and times; step 2 has service, area, message and Turnstile', async ({ page }) => {
    const errors = trackConsoleErrors(page)
    await page.goto(`/book/${SAMPLE_COOK}`)
    await expect(page.getByRole('heading', { name: 'Request a booking' })).toBeVisible()
    const steps = page.getByRole('list', { name: 'Booking steps' }).getByRole('listitem')
    await expect(steps).toHaveText(['Pick a time', 'Review & send', 'Request sent'])

    const step1 = page.getByTestId('booking-step-time')
    await expect(step1.getByLabel('Duration')).toHaveValue('4')
    const open = step1.getByRole('list').first().getByRole('button', { disabled: false })
    expect(await open.count()).toBeGreaterThan(0)
    await open.first().click()
    await page.getByTestId('slot-grid').getByRole('button', { disabled: false }).first().click()
    await step1.getByRole('button', { name: 'Continue' }).click()

    const form = page.getByTestId('booking-form')
    await expect(form.getByLabel('Service')).toHaveValue('4')
    await expect(form.getByLabel('Area')).toHaveValue(/^[1-9][0-9]*$/)
    await expect(form.getByLabel('Message to the worker (optional)')).toBeVisible()
    await expect(page.getByTestId('address-note')).toBeVisible()
    await expect(form.getByTestId('turnstile')).toBeVisible()
    await expect(form.getByRole('button', { name: 'Send booking request' })).toBeEnabled()
    await form.getByRole('button', { name: 'Back' }).click()
    await expect(step1).toBeVisible()
    expect(errors).toEqual([])
  })

  test('asks for a time before continuing', async ({ page }) => {
    await page.goto(`/book/${SAMPLE_COOK}`)
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByText('Choose a date and time.')).toBeVisible()
  })

  test('is reachable from the worker profile', async ({ page }) => {
    await page.goto(`/workers/${SAMPLE_COOK}`)
    await page.getByRole('link', { name: 'Send booking request' }).click()
    await expect(page).toHaveURL(new RegExp(`/book/${SAMPLE_COOK}$`))
  })

  test('workers who are not taking bookings cannot be booked', async ({ page }) => {
    await page.goto('/book/5a3e0000-0000-4000-8000-000000000006')
    await expect(page.getByText('This worker is not taking bookings right now.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled()
  })
})

test('dashboard needs an account', async ({ page }) => {
  await page.goto('/dashboard')
  // Builds without a backend say accounts are unavailable; live ones redirect to /signin.
  await expect(page.getByRole('heading', { name: /Accounts are temporarily unavailable|Sign in or create an account/ })).toBeVisible()
})

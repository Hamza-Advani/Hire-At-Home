import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from './helpers'

const SAMPLE_COOK = '5a3e0000-0000-4000-8000-000000000001'

test.describe('booking request', () => {
  test('form renders with service, area, time, notes and Turnstile', async ({ page }) => {
    const errors = trackConsoleErrors(page)
    await page.goto(`/book/${SAMPLE_COOK}`)
    await expect(page.getByRole('heading', { name: 'Request a booking' })).toBeVisible()
    const form = page.getByTestId('booking-form')
    await expect(form.getByLabel('Service')).toHaveValue('4')
    // Prefilled with the worker's main area (any real area id).
    await expect(form.getByLabel('Area')).toHaveValue(/^[1-9][0-9]*$/)
    await expect(form.getByLabel('Date and time')).toBeVisible()
    await expect(form.getByLabel(/Notes for the worker/)).toBeVisible()
    await expect(form.getByTestId('turnstile')).toBeVisible()
    await expect(form.getByRole('button', { name: 'Send booking request' })).toBeEnabled()
    expect(errors).toEqual([])
  })

  test('validates the date before sending', async ({ page }) => {
    await page.goto(`/book/${SAMPLE_COOK}`)
    await page.getByRole('button', { name: 'Send booking request' }).click()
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
    await expect(page.getByRole('button', { name: 'Send booking request' })).toBeDisabled()
  })
})

test('dashboard needs an account', async ({ page }) => {
  await page.goto('/dashboard')
  // Builds without a backend say accounts are unavailable; live ones redirect to /signin.
  await expect(page.getByRole('heading', { name: /Accounts are temporarily unavailable|Sign in or create an account/ })).toBeVisible()
})

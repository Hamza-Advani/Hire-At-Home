import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from './helpers'

test.describe('sign in', () => {
  test('shows the email OTP form with the Turnstile widget', async ({ page }) => {
    const errors = trackConsoleErrors(page)
    await page.goto('/signin')
    await expect(page.getByRole('heading', { name: 'Sign in or create an account' })).toBeVisible()
    await expect(page.getByLabel('Email address')).toBeVisible()
    await expect(page.getByRole('radio', { name: /Household/ })).toBeChecked()
    await expect(page.getByRole('button', { name: 'Email me a code' })).toBeVisible()
    await expect(page.getByTestId('turnstile')).toBeVisible()
    await expect(page.locator('script[src*="challenges.cloudflare.com/turnstile"]')).toHaveCount(1)
    // The widget lives in a closed shadow root; its hidden response input and
    // the Cloudflare frame prove it rendered (the test key returns a dummy token).
    await expect(page.locator('input[name="cf-turnstile-response"]')).toBeAttached({ timeout: 15_000 })
    await expect
      .poll(() => page.frames().some((f) => f.url().startsWith('https://challenges.cloudflare.com/')), { timeout: 15_000 })
      .toBe(true)
    expect(errors).toEqual([])
  })

  test('validates the email before sending', async ({ page }) => {
    await page.goto('/signin')
    await page.getByLabel('Email address').fill('not-an-email')
    await page.getByRole('button', { name: 'Email me a code' }).click()
    await expect(page.getByText('Enter a valid email address')).toBeVisible()
    await expect(page.getByLabel('Email address')).toHaveAttribute('aria-invalid', 'true')
  })

  test('header offers Log in and Sign up when signed out', async ({ page }) => {
    await page.goto('/')
    const banner = page.getByRole('banner')
    await banner.getByRole('link', { name: 'Sign up' }).click()
    await expect(page).toHaveURL(/\/signin\?mode=signup$/)
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
    // Log in is in the header on wider screens; phones reach it through the tab bar.
    await page.goto('/')
    const login = banner.getByRole('link', { name: 'Log in' })
    if (await login.isVisible()) await login.click()
    else await page.getByRole('navigation', { name: 'Quick' }).getByRole('link', { name: 'Bookings' }).click()
    await expect(page).toHaveURL(/\/signin$/)
  })

  test('a worker sign-up link preselects the Worker role', async ({ page }) => {
    await page.goto('/signin?mode=signup&role=worker')
    await expect(page.getByRole('radio', { name: /Worker/ })).toBeChecked()
  })
})

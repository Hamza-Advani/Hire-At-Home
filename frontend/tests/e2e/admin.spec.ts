import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from './helpers'

test('admin panel blocks visitors who are not admins', async ({ page }) => {
  const errors = trackConsoleErrors(page)
  await page.goto('/admin')
  // Demo deployments show 403 straight away; live ones send signed-out visitors to sign in.
  await expect(page.getByTestId('forbidden').or(page.getByRole('heading', { name: 'Sign in or create an account' }))).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Admin panel' })).toHaveCount(0)
  await expect(page.getByRole('tab')).toHaveCount(0)
  expect(errors).toEqual([])
})

test.describe('complaints page', () => {
  test('renders the form, Turnstile and WhatsApp link', async ({ page }) => {
    await page.goto('/complaints')
    await expect(page.getByRole('heading', { name: 'Report a problem' })).toBeVisible()
    const form = page.getByTestId('complaint-form')
    await expect(form.getByLabel('Subject')).toBeVisible()
    await expect(form.getByLabel('What happened?')).toBeVisible()
    await expect(form.getByTestId('turnstile')).toBeVisible()
    await expect(page.getByTestId('whatsapp-link').first()).toHaveAttribute('href', /^https:\/\/wa\.me\/923092827646/)
  })
})

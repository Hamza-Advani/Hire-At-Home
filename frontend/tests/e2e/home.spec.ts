import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from './helpers'

test.describe('home page', () => {
  test('loads with a heading, quick search and services', async ({ page }) => {
    const errors = trackConsoleErrors(page)
    await page.goto('/')
    await expect(page).toHaveTitle(/HireAtHome/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Find trusted workers, for any task')
    await expect(page.getByLabel('What work do you need?')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Browse by category' })).toBeVisible()
    for (const c of ['Home', 'Transport', 'Repairs', 'Business', 'Events']) {
      await expect(page.locator('.category-grid').getByRole('link', { name: c, exact: true })).toBeVisible()
    }
    await expect(page.getByRole('heading', { name: 'Top workers near you' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('has no WhatsApp links or demo wording', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('a[href*="wa.me"]')).toHaveCount(0)
    await expect(page.getByText(/demo mode|demo deployment/i)).toHaveCount(0)
  })

  test('has a description meta tag and a skip link', async ({ page }) => {
    await page.goto('/')
    const description = await page.locator('meta[name="description"]').getAttribute('content')
    expect(description?.length ?? 0).toBeGreaterThan(50)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused()
  })

  test('unknown routes show a not-found page', async ({ page }) => {
    await page.goto('/this-does-not-exist')
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  })
})

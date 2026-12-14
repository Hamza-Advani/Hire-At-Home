import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from './helpers'

test.describe('home page', () => {
  test('matches the prototype: hero, quick search, categories with counts, top-rated and trust panel', async ({ page }) => {
    const errors = trackConsoleErrors(page)
    await page.goto('/')
    await expect(page).toHaveTitle(/HireAtHome/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trusted home help in Karachi, booked with confidence.')
    await expect(page.getByLabel('What do you need?')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Browse by category' })).toBeVisible()
    for (const c of ['Maid', 'Driver', 'Cook', 'Nanny', 'Skilled', 'Cleaner']) {
      await expect(page.locator('.category-grid-p').getByRole('link', { name: new RegExp(`^${c}`) })).toBeVisible()
    }
    await expect(page.getByTestId('category-count').first()).toHaveText(/^[1-9][0-9]* workers$/)
    await expect(page.getByTestId('top-worker')).toHaveCount(4)
    await expect(page.getByRole('heading', { name: 'Why families trust us' })).toBeVisible()
    const nav = page.getByRole('navigation', { name: 'Main' })
    if (await nav.isVisible()) {
      for (const l of ['Find workers', 'How it works', 'For workers', 'Safety']) {
        await expect(nav.getByRole('link', { name: l })).toBeVisible()
      }
    }
    await expect(page.getByTestId('sample-notice')).toContainText('are fictional examples, not real workers')
    expect(errors).toEqual([])
  })

  test('quick search turns a category name into the category filter', async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('What do you need?').fill('Maid')
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await expect(page).toHaveURL(/category=maid/)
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

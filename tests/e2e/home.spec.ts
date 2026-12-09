import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from './helpers'

test.describe('home page', () => {
  test('loads with a heading, quick search and services', async ({ page }) => {
    const errors = trackConsoleErrors(page)
    await page.goto('/')
    await expect(page).toHaveTitle(/HireAtHome/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trusted home workers across Karachi')
    await expect(page.getByLabel('I need')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Services' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Ghar ka kaam' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('WhatsApp button links to the support number', async ({ page }) => {
    await page.goto('/')
    const links = page.getByTestId('whatsapp-link')
    await expect(links.first()).toBeVisible()
    const hrefs = await links.evaluateAll((els) => els.map((e) => e.getAttribute('href') ?? ''))
    expect(hrefs.length).toBeGreaterThanOrEqual(2)
    for (const href of hrefs) expect(href.startsWith('https://wa.me/923092827646')).toBe(true)
    await expect(links.first()).toHaveAttribute('target', '_blank')
    await expect(links.first()).toHaveAttribute('rel', /noopener/)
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

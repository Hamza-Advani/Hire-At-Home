import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from './helpers'

test.describe('worker profile', () => {
  test('opens from search and shows details, availability and reviews', async ({ page }) => {
    const errors = trackConsoleErrors(page)
    await page.goto('/search?service=cook&zone=Karachi%20East')
    await page.getByTestId('worker-card').first().getByRole('heading').getByRole('link').click()
    await expect(page).toHaveURL(/\/workers\/[0-9a-f-]{36}$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Sample')
    await expect(page.getByText('This is a sample profile')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Weekly availability' })).toBeVisible()
    await expect(page.getByRole('rowheader', { name: 'Monday' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Reviews \(\d+\)/ })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Request a booking' })).toBeVisible()
    await expect(page).toHaveTitle(/Cook in Gulshan-e-Iqbal/)
    expect(errors).toEqual([])
  })

  test('never shows a phone number on the public profile', async ({ page }) => {
    await page.goto('/search')
    const links = page.getByTestId('worker-card').getByRole('link')
    const count = await links.count()
    for (let i = 0; i < Math.min(count, 4); i++) {
      await page.goto('/search')
      await page.getByTestId('worker-card').nth(i).getByRole('link').click()
      await expect(page.getByTestId('phone-notice')).toBeVisible()
      const text = await page.locator('main').innerText()
      expect(text).not.toMatch(/03\d{2}-?\d{7}/)
    }
  })

  test('shows not found for unknown workers', async ({ page }) => {
    await page.goto('/workers/00000000-0000-4000-8000-000000000999')
    await expect(page.getByRole('heading', { name: 'Worker not found' })).toBeVisible()
  })
})

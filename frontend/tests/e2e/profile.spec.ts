import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from './helpers'

test.describe('worker profile', () => {
  test('opens from search by slug and shows the prototype sections', async ({ page }) => {
    const errors = trackConsoleErrors(page)
    await page.goto('/search?category=cook&zone=Karachi%20East')
    await page.getByTestId('worker-card').first().getByRole('heading').getByRole('link').click()
    // Profiles use readable slugs (/workers/rubina-b-12), not database ids.
    await expect(page).toHaveURL(/\/workers\/[a-z]+(-[a-z0-9]+)+$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Sample')
    await expect(page.getByText('This is a sample profile')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'About' })).toBeVisible()
    await expect(page.getByText('Experience', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Weekly availability' })).toBeVisible()
    await expect(page.getByRole('rowheader', { name: 'Monday' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Reviews \(\d+\)/ })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Send booking request' })).toBeVisible()
    await expect(page).toHaveTitle(/Cook in [A-Z]/)
    expect(errors).toEqual([])
  })

  test('masks the phone number until a request is accepted', async ({ page }) => {
    await page.goto('/search')
    const count = Math.min(await page.getByTestId('worker-card').count(), 4)
    for (let i = 0; i < count; i++) {
      await page.goto('/search')
      await page.getByTestId('worker-card').nth(i).getByRole('link', { name: /^View profile/ }).click()
      await expect(page.getByRole('img', { name: 'Phone number hidden' })).toHaveText('03•• ••• ••••')
      await expect(page.getByTestId('phone-notice')).toHaveText('Shown only after the worker accepts your request.')
      const text = await page.locator('main').innerText()
      expect(text).not.toMatch(/03\d{2}-?\d{7}/)
    }
  })

  test('month calendar shows free and off days and moves between months', async ({ page }) => {
    await page.goto('/workers/5a3e0000-0000-4000-8000-000000000001')
    const month = page.getByTestId('calendar-month')
    const first = await month.textContent()
    await expect(page.getByRole('button', { name: 'Previous month' })).toBeDisabled()
    await page.getByRole('button', { name: 'Next month' }).click()
    await expect(month).not.toHaveText(first ?? '')
    // Next month has no past days, so every day is Free, Booked or Off.
    const states = await page.locator('.month-cal td[data-state]').evaluateAll((tds) =>
      tds.map((td) => td.getAttribute('data-state')),
    )
    expect(states.length).toBeGreaterThanOrEqual(28)
    expect(states).toContain('free')
    expect(states.every((s) => s === 'free' || s === 'off' || s === 'booked')).toBe(true)
    await page.getByRole('button', { name: 'Next month' }).click()
    await expect(page.getByRole('button', { name: 'Next month' })).toBeDisabled()
  })

  test('reviews show confirmed employers, tags and a star breakdown', async ({ page }) => {
    await page.goto('/workers/5a3e0000-0000-4000-8000-000000000001')
    await expect(page.getByText('Confirmed employer').first()).toBeVisible()
    await expect(page.getByRole('list', { name: 'Ratings by stars' }).getByRole('listitem')).toHaveCount(5)
    await expect(page.getByRole('list', { name: 'What employers mention' })).toBeVisible()
    // Reviewers appear as first name and initial only.
    const names = await page.locator('.review-item header strong').allTextContents()
    for (const n of names) expect(n).toMatch(/^[A-Z][a-z]+ [A-Z]\.$/)
  })

  test('signed-out visitors are sent to sign in to save or report', async ({ page }) => {
    await page.goto('/workers/5a3e0000-0000-4000-8000-000000000001')
    await expect(page.getByRole('link', { name: 'Sign in to report this profile' })).toBeVisible()
    await page.getByRole('link', { name: 'Save to favourites' }).click()
    await expect(page).toHaveURL(/\/signin$/)
  })

  test('shows not found for unknown workers', async ({ page }) => {
    await page.goto('/workers/00000000-0000-4000-8000-000000000999')
    await expect(page.getByRole('heading', { name: 'Worker not found' })).toBeVisible()
    await page.goto('/workers/no-such-person')
    await expect(page.getByRole('heading', { name: 'Worker not found' })).toBeVisible()
  })
})

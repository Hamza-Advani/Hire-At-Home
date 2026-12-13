import { defineConfig, devices } from '@playwright/test'

/**
 * E2E tests run against a local preview build by default.
 * Set PLAYWRIGHT_BASE_URL to test a deployed site (Vercel preview or production).
 */
const externalBaseUrl = process.env.PLAYWRIGHT_BASE_URL

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: externalBaseUrl ?? 'http://localhost:4173',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'mobile-chrome', use: { ...devices['Pixel 7'] } },
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: externalBaseUrl
    ? undefined
    : {
        command: 'npm run build:e2e && npm run preview',
        url: 'http://localhost:4173',
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        // Cloudflare's always-pass TEST site key so the widget renders anywhere.
        // webServer.env replaces the environment, so keep process.env (PATH etc).
        env: {
          ...(process.env as Record<string, string>),
          VITE_TURNSTILE_SITE_KEY: process.env.VITE_TURNSTILE_SITE_KEY ?? '1x00000000000000000000AA',
        },
      },
})

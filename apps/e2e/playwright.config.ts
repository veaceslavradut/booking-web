import { defineConfig, devices } from '@playwright/test';

// Smoke tests run against a production build in demo mode: MSW answers GraphQL in the browser,
// so neither the BFF nor booking-api is needed.

const PORT = 4180;
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
    // The demo salon works in the browser's zone; pin it, and the clock (see fixtures.ts).
    timezoneId: 'Europe/Chisinau',
    locale: 'en-GB',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /screenshots\.spec\.ts/,
      // Locally, the installed Google Chrome saves downloading Playwright's Chromium.
      use: { ...devices['Desktop Chrome'], ...(CI ? {} : { channel: 'chrome' }) },
    },
    {
      name: 'screenshots',
      testMatch: /screenshots\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        ...(CI ? {} : { channel: 'chrome' }),
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: {
    command: `npm run build:demo -w @booking-web/web && npm run preview:demo -w @booking-web/web -- --port ${PORT} --strictPort`,
    cwd: '../..',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !CI,
    timeout: 180_000,
  },
});

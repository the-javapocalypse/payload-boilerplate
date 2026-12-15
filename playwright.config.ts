import { defineConfig, devices } from '@playwright/test'

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
import 'dotenv/config'

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/helpers/globalSetup.ts',
  globalTeardown: './tests/helpers/globalTeardown.ts',
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL: 'http://localhost:3000',

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /(themes-admin|cache|ads)\.e2e\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        // Locally use the system Chrome (Playwright's own Chromium is not downloaded).
        // CI installs chromium and sets nothing, so the bundled build is used. Override with PW_CHANNEL.
        channel: process.env.PW_CHANNEL ?? (process.env.CI ? undefined : 'chrome'),
      },
    },
    {
      // Switches the site's active theme and edits the site title, so these run alone after every other spec has finished.
      name: 'themes-admin',
      testMatch: /(themes-admin|cache)\.e2e\.spec\.ts/,
      dependencies: ['chromium'],
      use: {
        ...devices['Desktop Chrome'],
        channel: process.env.PW_CHANNEL ?? (process.env.CI ? undefined : 'chrome'),
      },
    },
    {
      // Turns ads on site-wide for the run (stubbed GPT), so it runs alone after everything else.
      name: 'ads',
      testMatch: /ads\.e2e\.spec\.ts/,
      dependencies: ['themes-admin'],
      use: {
        ...devices['Desktop Chrome'],
        channel: process.env.PW_CHANNEL ?? (process.env.CI ? undefined : 'chrome'),
      },
    },
  ],
  webServer: {
    // Reuses a server already on :3000 (local dev). CI builds first, so it runs the production server.
    command: process.env.CI ? 'npm run start' : 'npm run dev',
    reuseExistingServer: true,
    // Never let e2e runs (and the seed) write to object storage, whatever .env says.
    env: { S3_BUCKET: '' },
    url: 'http://localhost:3000',
    timeout: 120_000,
  },
})

import { test, expect, type Page } from '@playwright/test'

import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const theme = (page: Page) => page.locator('html').getAttribute('data-site-theme')

function previewUrl(extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({
    path: '/',
    previewSecret: process.env.PREVIEW_SECRET || '',
    ...extra,
  })
  return `/next/preview?${params.toString()}`
}

test.describe('Themes', () => {
  test('the html element carries the active theme slug', async ({ page }) => {
    await page.goto('/')
    expect(await theme(page)).toBe('twentyfive')
  })

  test('?theme= has no effect for an anonymous visitor', async ({ page }) => {
    await page.goto('/?theme=base')
    expect(await theme(page)).toBe('twentyfive')
    await page.goto('/posts/the-monday-that-never-started?theme=base')
    expect(await theme(page)).toBe('twentyfive')
  })

  test('the preview route refuses to set a theme override for an anonymous visitor', async ({
    page,
  }) => {
    const response = await page.goto(previewUrl({ theme: 'base' }))
    expect(response?.status()).toBe(403)
    await page.goto('/')
    expect(await theme(page)).toBe('twentyfive')
  })

  test.describe('logged in', () => {
    test.beforeAll(async () => {
      await seedTestUser()
    })

    test.afterAll(async () => {
      await cleanupTestUser()
    })

    test('preview with theme=base switches to base in draft mode only', async ({ browser }) => {
      const context = await browser.newContext()
      const page = await context.newPage()
      await login({ page, user: testUser })

      await page.goto(previewUrl({ theme: 'base' }))
      expect(await theme(page)).toBe('base')

      // The override sticks while draft mode is on, on other routes too.
      await page.goto('/posts/the-monday-that-never-started')
      expect(await theme(page)).toBe('base')
      await expect(page.locator('article h1')).toBeVisible()

      // Leaving draft mode (dropping its cookie) ignores the leftover theme cookie.
      await context.clearCookies({ name: '__prerender_bypass' })
      await page.goto('/')
      expect(await theme(page)).toBe('twentyfive')

      // Re-entering the preview without `theme` clears the override.
      await page.goto(previewUrl())
      expect(await theme(page)).toBe('twentyfive')
      await context.close()
    })

    test('an unknown theme slug in the preview URL is ignored', async ({ browser }) => {
      const context = await browser.newContext()
      const page = await context.newPage()
      await login({ page, user: testUser })

      await page.goto(previewUrl({ theme: 'does-not-exist' }))
      expect(await theme(page)).toBe('twentyfive')
      await context.close()
    })
  })
})

import { test, expect, type Page } from '@playwright/test'

import { login } from '../helpers/login'
import { testUser } from '../helpers/seedUser'

const expectTheme = (page: Page, slug: string) =>
  expect(page.locator('html')).toHaveAttribute('data-site-theme', slug)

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
    await expectTheme(page, 'twentyfive')
  })

  test('?theme= has no effect for an anonymous visitor', async ({ page }) => {
    await page.goto('/?theme=base')
    await expectTheme(page, 'twentyfive')
    await page.goto('/posts/the-monday-that-never-started?theme=base')
    await expectTheme(page, 'twentyfive')
  })

  test('the preview route refuses to set a theme override for an anonymous visitor', async ({
    page,
  }) => {
    const response = await page.goto(previewUrl({ theme: 'base' }))
    expect(response?.status()).toBe(403)
    await page.goto('/')
    await expectTheme(page, 'twentyfive')
  })

  test.describe('logged in', () => {
    test('preview with theme=base switches to base in draft mode only', async ({ browser }) => {
      const context = await browser.newContext()
      const page = await context.newPage()
      await login({ page, user: testUser })

      await page.goto(previewUrl({ theme: 'base' }))
      await expectTheme(page, 'base')

      // The override sticks while draft mode is on, on other routes too.
      await page.goto('/posts/the-monday-that-never-started')
      await expectTheme(page, 'base')
      await expect(page.locator('article h1')).toBeVisible()

      // Leaving draft mode (dropping its cookie) ignores the leftover theme cookie.
      await context.clearCookies({ name: '__prerender_bypass' })
      await page.goto('/')
      await expectTheme(page, 'twentyfive')

      // Re-entering the preview without `theme` clears the override.
      await page.goto(previewUrl())
      await expectTheme(page, 'twentyfive')
      await context.close()
    })

    test('an unknown theme slug in the preview URL is ignored', async ({ browser }) => {
      const context = await browser.newContext()
      const page = await context.newPage()
      await login({ page, user: testUser })

      await page.goto(previewUrl({ theme: 'does-not-exist' }))
      await expectTheme(page, 'twentyfive')
      await context.close()
    })
  })
})

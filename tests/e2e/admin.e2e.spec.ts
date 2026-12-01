import { test, expect, Page } from '@playwright/test'
import { login } from '../helpers/login'
import { testUser } from '../helpers/seedUser'

test.describe('Admin Panel', () => {
  let page: Page

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext()
    page = await context.newPage()

    await login({ page, user: testUser })
  })

  test('dashboard loads', async () => {
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/admin\/?$/)
    await expect(page.locator('span[title="Dashboard"]').first()).toBeVisible()
  })

  test('posts list loads', async () => {
    await page.goto('/admin/collections/posts')
    await expect(page.locator('h1', { hasText: 'Posts' }).first()).toBeVisible()
  })

  test('menus list loads', async () => {
    await page.goto('/admin/collections/menus')
    await expect(page.locator('h1', { hasText: 'Menus' }).first()).toBeVisible()
  })

  test('site settings global loads', async () => {
    await page.goto('/admin/globals/site-settings')
    await expect(page.locator('input[name="siteTitle"]')).toBeVisible()
  })

  test('new post shows the live preview pane at /posts/untitled', async () => {
    const errors: string[] = []
    const onPageError = (error: Error) => errors.push(error.message)
    page.on('pageerror', onPageError)

    let createdId: number | null = null
    try {
      await page.goto('/admin/collections/posts/create')
      // Opening "create" autosaves an empty draft and redirects to /posts/<id>.
      await page.waitForURL(/\/admin\/collections\/posts\/\d+/)
      createdId = Number(page.url().match(/posts\/(\d+)/)?.[1])

      await expect(page.locator('.live-preview-window')).toBeVisible()
      const iframe = page.locator('iframe.iframe-loader__iframe')
      await expect(iframe).toBeAttached()
      const src = (await iframe.getAttribute('src')) ?? ''
      const previewPath = new URL(src, 'http://localhost:3000').searchParams.get('path')
      expect(previewPath).toMatch(/^\/posts\/untitled(\?id=\d+)?$/)

      // The preview itself must render without a server error.
      const frame = page.frameLocator('iframe.iframe-loader__iframe')
      await expect(frame.locator('header.site-header')).toBeVisible({ timeout: 30_000 })
      await expect(frame.locator('body')).not.toContainText(/could not be found|application error/i)
      expect(errors).toEqual([])
    } finally {
      page.off('pageerror', onPageError)
      if (createdId) {
        // Navigate away first so autosave cannot recreate or touch the doc while we delete it.
        await page.goto('/admin')
        // Delete through the running server (as the logged-in e2e user) instead of a second
        // process, which would fight the server for the SQLite lock.
        const res = await page.request.delete(`/api/posts/${createdId}?trash=true`)
        if (!res.ok() && res.status() !== 404) console.warn(`cleanup: DELETE /api/posts/${createdId} -> ${res.status()}`)
      }
    }
  })

  // The visual editor (`.pve-shell`, see HANDOFF "Visual editor scroll") is reached via the
  // "full-screen visual editor" link on a saved post. Reaching it reliably needs a saved post
  // we may create/delete safely; add the scroll/sidebar regression once a disposable fixture
  // post exists (package for fixtures/seed data).
  test.fixme('visual editor shell scrolls and keeps the layout panel open', async () => {})
})

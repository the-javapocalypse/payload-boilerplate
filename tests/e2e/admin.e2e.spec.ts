import { test, expect, Page } from '@playwright/test'
import { AUTH_ORIGIN } from '../helpers/session'
import { login } from '../helpers/login'
import { authedRequest } from '../helpers/session'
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
        const res = await page.request.delete(`/api/posts/${createdId}?trash=true`, { headers: { Origin: AUTH_ORIGIN } })
        if (!res.ok() && res.status() !== 404) console.warn(`cleanup: DELETE /api/posts/${createdId} -> ${res.status()}`)
      }
    }
  })

  // The visual editor lives at /admin/visual-editor/posts/<id> (HANDOFF "Visual editor scroll"). A
  // disposable post with many blocks makes the fields column taller than the window, so the
  // .pve-shell overrides in custom.scss must make that column scroll instead of being clipped.
  test('visual editor shell scrolls and keeps the layout panel open', async () => {
    const api = await authedRequest()
    let id: number | null = null
    try {
      const created = await api.post('/api/posts', {
        data: {
          _status: 'draft',
          layout: Array.from({ length: 12 }, (_, i) => ({
            blockType: 'callout',
            text: `Filler ${i}`,
            title: `E2E block ${i}`,
          })),
          slug: `e2e-ve-${Date.now()}`,
          title: 'e2e visual editor',
        },
      })
      expect(created.ok()).toBe(true)
      id = (await created.json()).doc.id

      await page.setViewportSize({ width: 1400, height: 800 })
      await page.goto(`/admin/visual-editor/posts/${id}`)
      const shell = page.locator('.pve-shell')
      await expect(shell).toBeVisible({ timeout: 60_000 })
      const main = shell.locator('.collection-edit__main')
      await expect(main).toBeVisible({ timeout: 30_000 })
      await expect(main.locator('input, textarea').first()).toBeVisible()

      // The column is bounded by the window (not grown to its content) and scrolls on its own.
      const metrics = await main.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const style = getComputedStyle(el)
        return {
          bottom: box.bottom,
          clientHeight: el.clientHeight,
          overflowY: style.overflowY,
          scrollHeight: el.scrollHeight,
        }
      })
      expect(metrics.overflowY).toBe('auto')
      expect(metrics.bottom).toBeLessThanOrEqual(800 + 1)
      expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight)
      await main.evaluate((el) => el.scrollTo(0, el.scrollHeight))
      expect(await main.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)

      // The fields panel stays open and the Show/Hide layout toggle is hidden.
      const toggle = shell.locator('.pve-toolbar-items > button.btn')
      if (await toggle.count()) await expect(toggle.first()).toBeHidden()
    } finally {
      await page.goto('/admin')
      if (id != null) await api.delete(`/api/posts/${id}?trash=true`).catch(() => undefined)
      await api.dispose()
    }
  })
})

import { expect, test } from '@playwright/test'

import { AUTH_ORIGIN } from '../helpers/session'
import { login } from '../helpers/login'
import { testUser } from '../helpers/seedUser'

// Written against the existing helpers (see admin.e2e.spec.ts); not yet run.
test.describe('Admin UX', () => {
  test('dashboard shows At a Glance counts', async ({ page }) => {
    await login({ page, user: testUser })
    await page.goto('/admin')
    const glance = page.getByTestId('at-a-glance')
    await expect(glance).toBeVisible()
    await expect(glance.getByTestId('glance-pending-comments')).toContainText(/^\d+ Pending comments$/)
    await expect(glance.getByTestId('glance-pending-comments')).toHaveAttribute(
      'href',
      /where\[status\]\[equals\]=pending/,
    )
  })

  test('Quick Draft creates a draft post', async ({ page, request }) => {
    const user = testUser
    await login({ page, user })
    const title = `e2e-qd-${Date.now()}`
    let id: string | null = null
    try {
      await page.goto('/admin')
      await page.fill('#qd-title', title)
      await page.fill('#qd-body', 'Written from the dashboard.')
      await page.getByRole('button', { name: 'Save draft' }).click()
      await expect(page.getByTestId('quick-draft-saved')).toBeVisible({ timeout: 30_000 })
      const href = await page.getByTestId('quick-draft-saved').getByRole('link').getAttribute('href')
      id = href?.split('/').pop() ?? null
      await expect(page.getByTestId('recent-drafts')).toContainText(title)
      const res = await page.request.get(`/api/posts/${id}?draft=true&depth=0`, { headers: { Origin: AUTH_ORIGIN } })
      const doc = await res.json()
      expect(doc._status).toBe('draft')
      expect(doc.slug).toBe(title)
    } finally {
      if (id) await page.request.delete(`/api/posts/${id}?trash=true`, { headers: { Origin: AUTH_ORIGIN } }).catch(() => {})
      void request
    }
  })

  test('admin bar: visible when logged in, absent for anonymous, edit link targets the post', async ({ browser, page }) => {
    const anon = await browser.newContext()
    const anonPage = await anon.newPage()
    await anonPage.goto('/')
    await expect(anonPage.locator('#ooo-admin-bar')).toHaveCount(0)
    await anon.close()

    await login({ page, user: testUser })
    await page.goto('/')
    await expect(page.locator('#ooo-admin-bar')).toBeVisible()
    await expect(page.locator('#ooo-admin-bar').getByRole('button', { name: 'Log out' })).toBeVisible()

    // A known seeded post, never "the first published one": other specs create and delete disposable posts.
    const list = await (
      await page.request.get('/api/posts?where[slug][equals]=the-monday-that-never-started&limit=1&depth=0', { headers: { Origin: AUTH_ORIGIN } })
    ).json()
    const post = list.docs[0]
    expect(post).toBeTruthy()
    await page.goto(`/posts/${post.slug}`)
    const edit = page.locator('#ooo-admin-bar').getByRole('link', { name: 'Edit Post' })
    await expect(edit).toHaveAttribute('href', `/admin/collections/posts/${post.id}`)
  })
})

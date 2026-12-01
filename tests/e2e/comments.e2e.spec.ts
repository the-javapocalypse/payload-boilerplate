import { test, expect } from '@playwright/test'

import { testUser } from '../helpers/seedUser'

const SLUG = 'the-monday-that-never-started'

test.describe('Comments', () => {
  test('a visitor comments, sees it awaiting moderation, and it shows once approved', async ({ page, request }) => {
    const marker = `e2e-comment-${Date.now()}`
    let commentId: number | null = null
    let previousApproval: boolean | null = null

    // Logged-in API session as the shared e2e user (used to moderate and to clean up).
    const login = await request.post('/api/users/login', { data: testUser })
    expect(login.ok()).toBeTruthy()

    try {
      const settings = await (await request.get('/api/globals/site-settings')).json()
      previousApproval = settings.commentsRequireApproval !== false
      if (!previousApproval || settings.commentsEnabled === false) {
        const set = await request.post('/api/globals/site-settings', {
          data: { commentsEnabled: true, commentsRequireApproval: true },
        })
        expect(set.ok()).toBeTruthy()
      }

      await page.goto(`/posts/${SLUG}`)
      await expect(page.locator('#comments')).toBeVisible()
      await page.waitForLoadState('networkidle')
      // The form refuses submissions faster than 3 seconds after it was rendered.
      await page.waitForTimeout(3500)

      await page.getByLabel('Comment', { exact: true }).fill(`${marker} hello from the e2e test`)
      await page.getByLabel(/^Name/).fill('E2E Visitor')
      await page.getByLabel(/^Email/).fill('e2e-visitor@example.test')
      await page.getByRole('button', { name: 'Post comment' }).click()
      await expect(page.getByText(/awaiting moderation/i)).toBeVisible({ timeout: 15_000 })

      // Not public yet.
      await page.goto(`/posts/${SLUG}`)
      await expect(page.getByText(marker)).toHaveCount(0)

      // Approve through the API as the test user.
      const found = await request.get(
        `/api/comments?where[body][contains]=${marker}&depth=0&limit=1&overrideAccess=false`,
      )
      const doc = (await found.json()).docs[0]
      expect(doc.status).toBe('pending')
      commentId = doc.id
      const approve = await request.patch(`/api/comments/${commentId}`, { data: { status: 'approved' } })
      expect(approve.ok()).toBeTruthy()

      await page.goto(`/posts/${SLUG}`)
      await expect(page.locator('#comments').getByText(marker)).toBeVisible()
      await expect(page.locator('#comments ol.comment-list')).toBeVisible()
    } finally {
      if (commentId != null) await request.delete(`/api/comments/${commentId}`)
      else {
        const leftover = await request.get(`/api/comments?where[body][contains]=${marker}&depth=0&limit=10`)
        if (leftover.ok()) {
          for (const row of (await leftover.json()).docs ?? []) await request.delete(`/api/comments/${row.id}`)
        }
      }
      if (previousApproval === false) {
        await request.post('/api/globals/site-settings', { data: { commentsRequireApproval: false } })
      }
    }
  })
})

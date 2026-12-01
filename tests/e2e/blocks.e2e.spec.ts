import { test, expect } from '@playwright/test'

import { testUser } from '../helpers/seedUser'

/**
 * Embed + synced pattern blocks on a public page. Creates `e2e-` documents through the REST API as
 * the test user and removes them afterwards. Not run by the block-builder agent.
 */
test.describe('Embed and synced pattern blocks', () => {
  let patternId: number | undefined
  let pageId: number | undefined
  const slug = `e2e-blocks-${Date.now()}`

  test.afterAll(async ({ request }) => {
    if (pageId) await request.delete(`/api/pages/${pageId}?trash=false`).catch(() => undefined)
    if (patternId) await request.delete(`/api/reusable-blocks/${patternId}`).catch(() => undefined)
  })

  test('renders a YouTube iframe and a synced pattern', async ({ page, request }) => {
    const login = await request.post('/api/users/login', {
      data: { email: testUser.email, password: testUser.password },
    })
    expect(login.ok()).toBeTruthy()

    const pattern = await request.post('/api/reusable-blocks', {
      data: {
        _status: 'published',
        layout: [{ blockType: 'callout', text: 'Synced body', title: 'E2E synced title' }],
        title: 'e2e-synced-pattern',
      },
    })
    expect(pattern.ok()).toBeTruthy()
    patternId = (await pattern.json()).doc.id

    const created = await request.post('/api/pages', {
      data: {
        _status: 'published',
        layout: [
          { aspect: '16:9', blockType: 'embed', caption: 'e2e caption', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
          { blockType: 'reusableBlock', pattern: patternId },
        ],
        slug,
        title: 'e2e-blocks page',
      },
    })
    expect(created.ok()).toBeTruthy()
    pageId = (await created.json()).doc.id

    await page.goto(`/${slug}`)
    // Without network access to YouTube the embed degrades to a link card; either way no foreign host.
    const iframe = page.locator('.block-embed iframe')
    if (await iframe.count()) {
      const src = (await iframe.first().getAttribute('src')) ?? ''
      expect(new URL(src).hostname).toMatch(/^www\.youtube(-nocookie)?\.com$/)
      await expect(iframe.first()).toHaveAttribute('loading', 'lazy')
    } else {
      await expect(page.locator('.embed-card')).toHaveAttribute('href', /youtube\.com/)
    }
    await expect(page.getByText('e2e caption')).toBeVisible()
    await expect(page.getByText('E2E synced title')).toBeVisible()
  })
})

import { expect, test } from '@playwright/test'

import { authedRequest } from '../helpers/session'

/**
 * Site settings are cached across requests (src/frontend/data/chrome.ts). Saving through the API
 * runs the afterChange hook that clears the tag, so the next anonymous request shows the change.
 */
test.describe('Cross-request cache', () => {
  test('editing the site title shows on the home page right away', async ({ request: anon }) => {
    test.setTimeout(90_000)
    const request = await authedRequest()
    const current = (await (await request.get('/api/globals/site-settings')).json()) as { siteTitle?: string }
    const original = current.siteTitle ?? ''
    const changed = `${original || 'Site'} cache-check-${Date.now()}`
    const setTitle = (siteTitle: string) =>
      request.post('/api/globals/site-settings', { data: { siteTitle } })

    try {
      // Warm the cache with the original title, then change it.
      expect(await (await anon.get('/')).text()).toContain(original)
      expect((await setTitle(changed)).ok()).toBe(true)
      expect(await (await anon.get('/')).text()).toContain(changed)
    } finally {
      expect((await setTitle(original)).ok()).toBe(true)
      await request.dispose()
    }
    expect(await (await anon.get('/')).text()).not.toContain('cache-check-')
  })
})

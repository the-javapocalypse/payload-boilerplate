import { expect, test, type APIRequestContext } from '@playwright/test'

import { testUser } from '../helpers/testUser'

const KNOWN_POST = 'the-monday-that-never-started'

test.describe('Feed, sitemap, robots', () => {
  test('/feed.xml is RSS with an atom self link', async ({ request }) => {
    const res = await request.get('/feed.xml')
    expect(res.status()).toBe(200)
    expect(res.headers()['content-type']).toContain('application/rss+xml')
    const xml = await res.text()
    expect(xml).toContain('<rss version="2.0"')
    expect(xml).toContain('rel="self"')
    expect(xml).toContain(`/posts/${KNOWN_POST}`)
  })

  test('/sitemap.xml lists a known post', async ({ request }) => {
    const res = await request.get('/sitemap.xml')
    expect(res.status()).toBe(200)
    expect(await res.text()).toContain(`/posts/${KNOWN_POST}`)
  })

  test('/robots.txt disallows /admin and names the sitemap', async ({ request }) => {
    const text = await (await request.get('/robots.txt')).text()
    expect(text).toMatch(/Disallow: \/admin/)
    expect(text).toMatch(/Sitemap: .*\/sitemap\.xml/)
  })
})

async function login(request: APIRequestContext) {
  const res = await request.post('/api/users/login', { data: testUser })
  expect(res.ok()).toBe(true)
}

test.describe('Redirects', () => {
  test('changing a published post slug redirects the old URL to the new one', async ({ request }) => {
    test.setTimeout(60_000)
    await login(request)
    const stamp = Date.now()
    const oldSlug = `e2e-seo-old-${stamp}`
    const newSlug = `e2e-seo-new-${stamp}`
    let postId: number | string | undefined

    try {
      const created = await request.post('/api/posts', {
        data: { _status: 'published', slug: oldSlug, title: `e2e-seo ${stamp}` },
      })
      expect(created.ok()).toBe(true)
      postId = (await created.json()).doc.id

      const updated = await request.patch(`/api/posts/${postId}`, { data: { slug: newSlug } })
      expect(updated.ok()).toBe(true)

      // The proxy keeps its redirect map for a few seconds.
      await expect
        .poll(
          async () => {
            const res = await request.get(`/posts/${oldSlug}`, { maxRedirects: 0 })
            return `${res.status()} ${res.headers().location ?? ''}`
          },
          { timeout: 20_000 },
        )
        .toMatch(new RegExp(`^30[1278] .*/posts/${newSlug}$`))

      const final = await request.get(`/posts/${oldSlug}`)
      expect(final.status()).toBe(200)
      expect(final.url()).toContain(`/posts/${newSlug}`)
    } finally {
      if (postId !== undefined) await request.delete(`/api/posts/${postId}?trash=false`).catch(() => undefined)
      const found = await request
        .get(`/api/redirects?where[from][like]=e2e-seo-&limit=50&depth=0`)
        .then((res) => res.json())
        .catch(() => ({ docs: [] }))
      for (const doc of found.docs ?? []) await request.delete(`/api/redirects/${doc.id}`).catch(() => undefined)
    }
  })
})

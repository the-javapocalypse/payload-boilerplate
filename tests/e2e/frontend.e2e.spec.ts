import { test, expect } from '@playwright/test'

import { siteConfig } from '../../src/site.config'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const BASE = 'http://localhost:3000'

// Expected title: the live Site settings value when readable, else the config default.
async function expectedSiteTitle(): Promise<string> {
  try {
    const res = await fetch(`${BASE}/api/globals/site-settings`)
    if (res.ok) {
      const data = (await res.json()) as { siteTitle?: unknown }
      if (typeof data.siteTitle === 'string' && data.siteTitle.trim()) return data.siteTitle.trim()
    }
  } catch {
    // fall through to the default
  }
  return siteConfig.name
}

async function postTitle(slug: string): Promise<string> {
  const res = await fetch(`${BASE}/api/posts?where[slug][equals]=${slug}&limit=1&depth=0`)
  const data = (await res.json()) as { docs: { title: string }[] }
  return data.docs[0].title
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

test.describe('Frontend', () => {
  test('homepage renders with the site title as first h1', async ({ page }) => {
    const siteTitle = await expectedSiteTitle()
    const response = await page.goto('/')
    expect(response?.status()).toBe(200)

    await expect(page).toHaveTitle(new RegExp(escapeRegExp(siteTitle)))
    await expect(page.locator('h1').first()).toHaveText(siteTitle)
  })

  test('header and footer are full width with a ~645px inner column', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/')

    for (const [bar, inner] of [
      ['header.site-header', '.site-header-inner'],
      ['footer.site-footer', '.site-footer-inner'],
    ]) {
      const outer = await page.locator(bar).boundingBox()
      expect(outer, bar).not.toBeNull()
      expect(Math.round(outer!.width), `${bar} width`).toBe(1280)

      const column = await page.locator(`${bar} ${inner}`).boundingBox()
      expect(column, inner).not.toBeNull()
      expect(Math.abs(column!.width - 645), `${inner} width`).toBeLessThanOrEqual(2)
    }
  })

  test('published post renders with its title as h1', async ({ page }) => {
    const slug = 'the-monday-that-never-started'
    const title = await postTitle(slug)
    const response = await page.goto(`/posts/${slug}`)
    expect(response?.status()).toBe(200)
    await expect(page.locator('article h1, h1').first()).toHaveText(title)
  })

  test('draft post is a 404 for anonymous visitors', async ({ page }) => {
    const response = await page.goto('/posts/the-train-from-porto')
    expect(response?.status()).toBe(404)
  })

  test('category filter lists only that category', async ({ page }) => {
    await page.goto('/?category=field-notes')
    const items = page.locator('.index-item')
    await expect(items.first()).toBeVisible()

    const hrefs = await items.evaluateAll((els) => els.map((el) => el.getAttribute('href')))
    expect(hrefs.sort()).toEqual([
      '/posts/the-monday-that-never-started',
      '/posts/what-to-pack-when-the-trip-is-the-office',
    ])
    for (const kicker of await page.locator('.index-item .kicker').allTextContents()) {
      expect(kicker).toMatch(/field notes/i)
    }
  })

  test('tag filter lists only posts with that tag (when tags exist)', async ({ page, request }) => {
    const res = await request.get('/api/tags?limit=1&depth=0')
    const tag = (await res.json()).docs?.[0] as { slug: string } | undefined
    test.skip(!tag, 'no tags in this database')
    await page.goto(`/?tag=${tag!.slug}`)
    const allPosts = await (await request.get('/api/posts?depth=0&limit=50&where[_status][equals]=published')).json()
    const tagged = await (
      await request.get(`/api/posts?depth=1&limit=50&where[_status][equals]=published&where[tags.slug][equals]=${tag!.slug}`)
    ).json()
    expect(tagged.totalDocs).toBeLessThanOrEqual(allPosts.totalDocs)
    await expect(page.locator('.index-item')).toHaveCount(tagged.docs.length)
  })

  test('short article keeps the footer on the bottom edge of the window', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1400 })
    const response = await page.goto('/posts/three-cafes-that-will-let-you-stay')
    expect(response?.status()).toBe(200)

    const footer = await page.locator('footer.site-footer').boundingBox()
    expect(footer).not.toBeNull()
    expect(Math.abs(footer!.y + footer!.height - 1400)).toBeLessThanOrEqual(2)
  })
})

test.describe('Pages', () => {
  // Disposable pages created through the API as the dedicated e2e user, removed afterwards.
  const unique = `e2e-page-${Date.now()}`
  const created: number[] = []
  let cookie = ''

  test.beforeAll(async () => {
    await seedTestUser()
    const res = await fetch(`${BASE}/api/users/login`, {
      body: JSON.stringify(testUser),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })
    expect(res.ok).toBe(true)
    const { token } = (await res.json()) as { token: string }
    cookie = `payload-token=${token}`
  })

  test.afterAll(async () => {
    try {
      // Children were created after their parent, so reverse order deletes children first.
      for (const id of [...created].reverse()) {
        const res = await fetch(`${BASE}/api/pages/${id}?trash=true`, { headers: { Cookie: cookie }, method: 'DELETE' })
        if (!res.ok) console.warn(`cleanup: DELETE /api/pages/${id} -> ${res.status}`)
      }
    } finally {
      await cleanupTestUser()
    }
  })

  async function createPage(data: Record<string, unknown>): Promise<{ id: number; slug: string }> {
    const res = await fetch(`${BASE}/api/pages`, {
      body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      method: 'POST',
    })
    expect(res.status).toBe(201)
    const doc = (await res.json()).doc as { id: number; slug: string }
    created.push(doc.id)
    return doc
  }

  test('published nested page renders at its full path; draft is a 404', async ({ page }) => {
    const parent = await createPage({ title: `Parent ${unique}`, slug: `${unique}-p`, _status: 'published' })
    const child = await createPage({
      title: `Child ${unique}`,
      slug: `${unique}-c`,
      parent: parent.id,
      template: 'full-width',
      _status: 'published',
    })
    const draft = await createPage({ title: `Draft ${unique}`, slug: `${unique}-d`, _status: 'draft' })

    const ok = await page.goto(`/${parent.slug}/${child.slug}`)
    expect(ok?.status()).toBe(200)
    await expect(page.locator('article h1')).toHaveText(`Child ${unique}`)
    await expect(page.locator('article[data-template="full-width"]')).toHaveCount(1)

    // A nested page is not reachable at the wrong path.
    expect((await page.goto(`/${child.slug}`))?.status()).toBe(404)
    expect((await page.goto(`/other/${child.slug}`))?.status()).toBe(404)

    expect((await page.goto(`/${draft.slug}`))?.status()).toBe(404)
  })
})

test.describe('Post visibility', () => {
  // Disposable posts created through the API as the dedicated e2e user, removed afterwards.
  const unique = `e2e-vis-${Date.now()}`
  const secret = 'e2e-post-secret'
  const created: number[] = []
  let cookie = ''

  test.beforeAll(async () => {
    await seedTestUser()
    const res = await fetch(`${BASE}/api/users/login`, {
      body: JSON.stringify(testUser),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })
    expect(res.ok).toBe(true)
    const { token } = (await res.json()) as { token: string }
    cookie = `payload-token=${token}`
  })

  test.afterAll(async () => {
    try {
      for (const id of [...created].reverse()) {
        // Payload's delete is permanent; trash=true also matches already-trashed docs.
        const res = await fetch(`${BASE}/api/posts/${id}?trash=true`, { headers: { Cookie: cookie }, method: 'DELETE' })
        if (!res.ok) console.warn(`cleanup: DELETE /api/posts/${id} -> ${res.status}`)
      }
    } finally {
      await cleanupTestUser()
    }
  })

  async function createPost(data: Record<string, unknown>): Promise<{ id: number; slug: string }> {
    const res = await fetch(`${BASE}/api/posts`, {
      body: JSON.stringify({ _status: 'published', ...data }),
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      method: 'POST',
    })
    expect(res.status).toBe(201)
    const doc = (await res.json()).doc as { id: number; slug: string }
    created.push(doc.id)
    return doc
  }

  const body = (text: string) => [{ blockType: 'callout', title: text, text: 'Hidden until unlocked.' }]

  test('private post is a 404 for anonymous visitors', async ({ page }) => {
    const post = await createPost({
      title: `Private ${unique}`,
      slug: `${unique}-private`,
      visibility: 'private',
      layout: body('Private body'),
    })
    expect((await page.goto(`/posts/${post.slug}`))?.status()).toBe(404)
    await page.goto('/')
    await expect(page.locator('.index-item', { hasText: `Private ${unique}` })).toHaveCount(0)
  })

  test('password post shows a form, stays locked on a wrong password, reveals on the right one', async ({
    page,
    context,
  }) => {
    const post = await createPost({
      title: `Locked ${unique}`,
      slug: `${unique}-locked`,
      excerpt: 'Secret standfirst',
      visibility: 'password',
      password: secret,
      layout: body('Secret body heading'),
    })

    // The list shows the title as "Protected: ..." without the excerpt.
    await page.goto('/')
    const item = page.locator('.index-item', { hasText: `Locked ${unique}` })
    await expect(item).toHaveCount(1)
    await expect(item.locator('h2')).toHaveText(`Protected: Locked ${unique}`)
    await expect(item).not.toContainText('Secret standfirst')

    await page.goto(`/posts/${post.slug}`)
    await expect(page.locator('input[type="password"]')).toBeVisible()
    await expect(page.locator('body')).not.toContainText('Secret body heading')

    await page.fill('input[type="password"]', 'wrong-password')
    await page.click('button[type="submit"]')
    await expect(page.locator('.post-password-error')).toBeVisible()
    await expect(page.locator('body')).not.toContainText('Secret body heading')

    await page.fill('input[type="password"]', secret)
    await page.click('button[type="submit"]')
    await expect(page.locator('body')).toContainText('Secret body heading')
    await expect(page.locator('input[type="password"]')).toHaveCount(0)

    // The unlock cookie is httpOnly and scoped to this post.
    const unlock = (await context.cookies()).find((c) => c.name.startsWith('post_unlock_'))
    expect(unlock?.httpOnly).toBe(true)
    expect(unlock?.path).toBe(`/posts/${post.slug}`)
  })

  test('the REST API never returns the password to anonymous clients', async ({ request }) => {
    const post = await createPost({
      title: `Api ${unique}`,
      slug: `${unique}-api`,
      visibility: 'password',
      password: secret,
    })
    const res = await request.get(`/api/posts/${post.id}?depth=0`)
    expect(res.status()).toBe(200)
    expect(await res.text()).not.toContain(secret)
  })
})

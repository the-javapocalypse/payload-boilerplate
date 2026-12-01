import { test, expect } from '@playwright/test'

import { siteConfig } from '../../src/site.config'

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

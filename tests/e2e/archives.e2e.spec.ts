import { expect, test } from '@playwright/test'

const BASE = 'http://localhost:3000'

async function firstUserSlug(): Promise<string> {
  const res = await fetch(`${BASE}/api/users?limit=1&sort=id&depth=0`)
  const data = (await res.json()) as { docs: { slug?: string }[] }
  return data.docs[0]?.slug ?? 'mira-chen'
}

test.describe('Archives, search and pagination', () => {
  test('old ?category= URL redirects to /category/<slug> and lists only that category', async ({
    page,
  }) => {
    const response = await page.goto('/?category=field-notes')
    expect(page.url()).toBe(`${BASE}/category/field-notes`)
    expect(response?.status()).toBe(200)
    await expect(page.locator('h1').first()).toHaveText(/field notes/i)
    const hrefs = await page.locator('.index-item, .mag-card').evaluateAll((els) =>
      els.map((el) => el.getAttribute('href')),
    )
    expect(hrefs.length).toBeGreaterThan(0)
    expect(hrefs).not.toContain('/posts/three-cafes-that-will-let-you-stay')
  })

  test('the redirect for old filters is permanent', async ({ request }) => {
    const res = await request.get('/?tag=anything', { maxRedirects: 0 })
    expect(res.status()).toBe(308)
    expect(res.headers().location).toContain('/tag/anything')
  })

  test('search finds the Kyoto post', async ({ page }) => {
    await page.goto('/search?q=kyoto')
    await expect(page.getByRole('link', { name: /kyoto/i }).first()).toBeVisible()
    await expect(page.locator('h1')).toContainText('kyoto')
  })

  test('empty search shows a form, no results list', async ({ page }) => {
    const response = await page.goto('/search')
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('search').first()).toBeVisible()
  })

  test('author archive of the first user renders', async ({ page }) => {
    const slug = await firstUserSlug()
    const response = await page.goto(`/author/${slug}`)
    expect(response?.status()).toBe(200)
    await expect(page.locator('h1')).toBeVisible()
  })

  test('date archive lists November posts', async ({ page }) => {
    const response = await page.goto('/2026/11')
    expect(response?.status()).toBe(200)
    await expect(page.locator('h1')).toHaveText('November 2026')
    expect(await page.locator('.index-item, .mag-card').count()).toBeGreaterThan(0)
  })

  test('invalid date and out-of-range pages are 404', async ({ request }) => {
    expect((await request.get('/page/999')).status()).toBe(404)
    expect((await request.get('/2026/13')).status()).toBe(404)
    expect((await request.get('/category/field-notes/page/999')).status()).toBe(404)
  })

  test('/page/1 redirects to the canonical index', async ({ request }) => {
    const res = await request.get('/page/1', { maxRedirects: 0 })
    expect(res.status()).toBe(308)
    expect(new URL(res.headers().location, BASE).pathname).toBe('/')
  })
})

import { test, expect, Page } from '@playwright/test'

import { siteConfig } from '../../src/site.config'

// Expected title: the live Site settings value when readable, else the config default.
async function expectedSiteTitle(): Promise<string> {
  try {
    const res = await fetch('http://localhost:3000/api/globals/site-settings')
    if (res.ok) {
      const data = (await res.json()) as { siteTitle?: unknown }
      if (typeof data.siteTitle === 'string' && data.siteTitle.trim()) return data.siteTitle.trim()
    }
  } catch {
    // fall through to the default
  }
  return siteConfig.name
}

test.describe('Frontend', () => {
  let page: Page

  test.beforeAll(async ({ browser }, testInfo) => {
    const context = await browser.newContext()
    page = await context.newPage()
  })

  test('can go on homepage', async ({ page }) => {
    const siteTitle = await expectedSiteTitle()
    await page.goto('http://localhost:3000')

    await expect(page).toHaveTitle(new RegExp(siteTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))

    const heading = page.locator('h1').first()

    await expect(heading).toHaveText(siteTitle)
  })
})

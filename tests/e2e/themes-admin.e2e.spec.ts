import { expect, test } from '@playwright/test'

import { AUTH_ORIGIN } from '../helpers/session'
import { login } from '../helpers/login'
import { testUser } from '../helpers/seedUser'

const RESTORE = 'twentyfive'

test.describe('Appearance > Themes admin view', () => {
  test('lists theme cards, marks the active one, and activates a theme', async ({ browser, request }) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    await login({ page, user: testUser })

    try {
      await page.goto('/admin/themes')
      await expect(page.locator('.themes-card[data-theme-slug="base"]')).toBeVisible()
      const active = page.locator('.themes-card[data-theme-slug="twentyfive"]')
      await expect(active).toBeVisible()
      await expect(active.locator('.themes-card__badge')).toHaveText('Active')
      await expect(active).toContainText('Child of')
      await expect(page.locator('.themes-card__badge')).toHaveCount(1)

      // Preview URLs carry no secret.
      expect(await page.content()).not.toContain('previewSecret')

      const base = page.locator('.themes-card[data-theme-slug="base"]')
      await base.getByRole('button', { name: 'Activate' }).click()
      await expect(base.locator('.themes-card__badge')).toHaveText('Active')

      const res = await request.get('/')
      expect(await res.text()).toContain('data-site-theme="base"')
    } finally {
      const res = await page.request.post('/api/themes-admin/activate', { data: { theme: RESTORE }, headers: { Origin: AUTH_ORIGIN } })
      expect(res.ok()).toBe(true)
      await context.close()
    }

    const after = await request.get('/')
    expect(await after.text()).toContain(`data-site-theme="${RESTORE}"`)
  })

  test('the preview endpoint is closed to anonymous visitors', async ({ request }) => {
    const res = await request.get('/api/themes-admin/preview?theme=base', { maxRedirects: 0 })
    expect(res.status()).toBe(403)
    const act = await request.post('/api/themes-admin/activate', { data: { theme: 'base' } })
    expect(act.status()).toBe(403)
  })
})

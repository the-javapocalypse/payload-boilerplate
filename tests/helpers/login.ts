import type { Page } from '@playwright/test'
import { expect } from '@playwright/test'

import { sharedToken } from './session'

export interface LoginOptions {
  page: Page
  user: {
    email: string
    password: string
  }
}

/**
 * Authenticates the page's context as the shared e2e user by installing the token created once in
 * globalSetup (see session.ts), then opens the dashboard. No per-test login: parallel logins race
 * on the user's session array.
 */
export async function login({ page }: LoginOptions): Promise<void> {
  await page.context().addCookies([{ name: 'payload-token', url: 'http://localhost:3000', value: sharedToken() }])
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/?$/, { timeout: 30_000 })
  await expect(page.locator('span[title="Dashboard"]').first()).toBeVisible({ timeout: 30_000 })
}

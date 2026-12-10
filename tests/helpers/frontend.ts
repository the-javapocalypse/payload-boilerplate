/**
 * Helpers for the src/frontend specs: sign a seeded user in for `getCurrentUser()` (via the mocked
 * request headers/cookies) and patch Site settings with a guaranteed restore.
 */
import { vi } from 'vitest'

import { setCookies, setHeaders } from './nextMocks'
import { getTestPayload } from './payload'

// React's `cache()` memoises per call-site outside a request; here there is no request scope, so make
// it a passthrough (otherwise `getCurrentUser` / `loadChrome` would return the first result forever).
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return { ...actual, cache: <T extends (...args: never[]) => unknown>(fn: T) => fn }
})

export const SEED_PASSWORD = 'seed-pw-123456'

/** Logs the seeded user in and makes the mocked request carry the Payload auth cookie. */
export async function signInAs(user: { email: string }): Promise<string> {
  const payload = await getTestPayload()
  const { token } = await payload.login({ collection: 'users', data: { email: user.email, password: SEED_PASSWORD } })
  if (!token) throw new Error('login returned no token')
  setCookies({ 'payload-token': token })
  setHeaders({ cookie: `payload-token=${token}`, origin: 'http://localhost:3000' })
  return token
}

/** Updates site-settings and returns a function that puts the previous values back. */
export async function patchSettings(data: Record<string, unknown>): Promise<() => Promise<void>> {
  const payload = await getTestPayload()
  const before = (await payload.findGlobal({ slug: 'site-settings', depth: 0 })) as unknown as Record<string, unknown>
  const previous: Record<string, unknown> = {}
  for (const key of Object.keys(data)) previous[key] = before[key] ?? null
  await payload.updateGlobal({ slug: 'site-settings', data: data as never })
  return async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: previous as never })
  }
}

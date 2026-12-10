/**
 * Helpers for the app/route specs (`app-*`): signing in a seeded user for request-scoped code.
 *
 *   const auth = await authHeaders(seed, 'administrator')   // { authorization: 'JWT ...' }
 *   setHeaders(auth)                                         // getCurrentUser() now sees that user
 */
import { getTestPayload, type SeedKit } from './payload'
import type { Role } from './users'

export const SEED_PASSWORD = 'seed-pw-123456'

/** Creates a user of `role` through the seed kit, logs in and returns the JWT. */
export async function loginToken(seed: SeedKit, role: Role = 'administrator', extra: Record<string, unknown> = {}) {
  const payload = await getTestPayload()
  const user = await seed.user(role, extra)
  const { token } = await payload.login({ collection: 'users', data: { email: user.email, password: SEED_PASSWORD } })
  if (!token) throw new Error('login returned no token')
  return { token, user }
}

export async function authHeaders(seed: SeedKit, role: Role = 'administrator') {
  const { token, user } = await loginToken(seed, role)
  return { headers: { authorization: `JWT ${token}` }, token, user }
}

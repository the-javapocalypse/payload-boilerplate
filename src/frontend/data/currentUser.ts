import { headers } from 'next/headers'
import { getPayload } from 'payload'
import { cache } from 'react'

import config from '@/payload.config'

/**
 * The logged-in Payload user of this request (any role), or null. `payload.auth` verifies the JWT
 * and loads the user, so it runs once per request no matter how many callers ask.
 */
export const getCurrentUser = cache(async () => {
  const payload = await getPayload({ config })
  try {
    const { user } = await payload.auth({ headers: await headers() })
    return user ?? null
  } catch {
    return null
  }
})

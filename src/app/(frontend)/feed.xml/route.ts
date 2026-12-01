import { getPayload } from 'payload'

import { buildFeed, FEED_HEADERS } from '@/frontend/data/seo'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

export async function GET(): Promise<Response> {
  const payload = await getPayload({ config })
  return new Response(await buildFeed(payload), { headers: FEED_HEADERS })
}

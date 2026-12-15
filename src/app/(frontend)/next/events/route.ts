import { after, type NextRequest } from 'next/server'

import { createRateLimiter, handleCollect } from '@/analytics/collect'
import { parseAnalyticsSettings } from '@/analytics/config'
import { getCollector, getKnownCreativeIds } from '@/analytics/server'
import { clientIp } from '@/frontend/antispam'
import { csrfOrigins } from '@/utilities/security'

const rateLimiter = createRateLimiter()

/** First-party analytics ingestion. See src/analytics/collect.ts and docs/analytics.md. */
export async function POST(request: NextRequest): Promise<Response> {
  return handleCollect(request, {
    allowedOrigins: csrfOrigins(),
    clientIp: (headers) => clientIp(headers),
    collector: getCollector(),
    knownCreativeIds: getKnownCreativeIds,
    defer: (task) => after(task),
    logger: { error: (message) => console.error(message) },
    rateLimiter,
    settings: parseAnalyticsSettings(),
  })
}

import crypto from 'node:crypto'

import type { PayloadRequest, TaskConfig } from 'payload'

import { isAdminUser } from '../access'
import { FEEDS_QUEUE, isFeedDue } from './config'

/** Constant-time string comparison (hashes first so lengths do not leak). */
function safeEqual(a: string, b: string): boolean {
  const left = crypto.createHash('sha256').update(a).digest()
  const right = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(left, right)
}

/**
 * Who may call `GET /api/payload-jobs/run`: an administrator, or a caller sending
 * `Authorization: Bearer <CRON_SECRET>` (what Vercel Cron sends). Without CRON_SECRET set, only administrators.
 */
export function canRunJobs({ req }: { req: Pick<PayloadRequest, 'headers' | 'user'> }, env: Record<string, string | undefined> = process.env): boolean {
  if (isAdminUser(req.user as { role?: string | null } | null | undefined)) return true
  const secret = env.CRON_SECRET
  if (!secret) return false
  const header = req.headers.get('authorization') ?? ''
  const match = /^Bearer (.+)$/.exec(header)
  return Boolean(match) && safeEqual(match![1], secret)
}

export const importFeedTask: TaskConfig<'importFeed'> = {
  slug: 'importFeed',
  label: 'Import feed',
  retries: 2,
  inputSchema: [{ name: 'feedId', type: 'text', required: true }],
  outputSchema: [
    { name: 'created', type: 'number' },
    { name: 'skipped', type: 'number' },
    { name: 'failed', type: 'number' },
    { name: 'status', type: 'text' },
  ],
  handler: async ({ input, req }) => {
    const { importFeed } = await import('./importFeed')
    // Feed problems are recorded on the feed (lastRun); only unexpected errors throw and trigger a retry.
    const summary = await importFeed(req.payload, input.feedId)
    return { output: { created: summary.created, failed: summary.failed, skipped: summary.skipped, status: summary.status } }
  },
}

export const queueDueFeedsTask: TaskConfig<'queueDueFeeds'> = {
  slug: 'queueDueFeeds',
  label: 'Queue due feeds',
  schedule: [{ cron: '*/15 * * * *', queue: FEEDS_QUEUE }],
  outputSchema: [{ name: 'queued', type: 'number' }],
  handler: async ({ req }) => {
    const { payload } = req
    const now = new Date()
    let queued = 0
    let page = 1
    for (;;) {
      const feeds = await payload.find({
        collection: 'feeds',
        depth: 0,
        limit: 100,
        overrideAccess: true,
        page,
        where: { enabled: { equals: true } },
      })
      for (const feed of feeds.docs) {
        if (!isFeedDue(feed, now)) continue
        // Skip feeds that already have an importFeed job waiting.
        const pending = await payload.find({
          collection: 'payload-jobs',
          depth: 0,
          limit: 1,
          overrideAccess: true,
          where: {
            and: [
              { taskSlug: { equals: 'importFeed' } },
              { completedAt: { exists: false } },
              { hasError: { not_equals: true } },
              { 'input.feedId': { equals: String(feed.id) } },
            ],
          },
        })
        if (pending.totalDocs > 0) continue
        await payload.jobs.queue({ input: { feedId: String(feed.id) }, queue: FEEDS_QUEUE, task: 'importFeed' })
        queued += 1
      }
      if (!feeds.hasNextPage) break
      page += 1
    }
    return { output: { queued } }
  },
}

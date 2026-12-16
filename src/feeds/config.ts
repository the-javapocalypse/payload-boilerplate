/** Shared, dependency-free constants for the feed importer (safe to import from collection configs). */

export const FEED_INTERVALS = [
  { label: 'Every 15 minutes', ms: 15 * 60_000, value: '15m' },
  { label: 'Every 30 minutes', ms: 30 * 60_000, value: '30m' },
  { label: 'Every hour', ms: 60 * 60_000, value: '1h' },
  { label: 'Every 3 hours', ms: 3 * 60 * 60_000, value: '3h' },
  { label: 'Every 6 hours', ms: 6 * 60 * 60_000, value: '6h' },
  { label: 'Every 12 hours', ms: 12 * 60 * 60_000, value: '12h' },
  { label: 'Every 24 hours', ms: 24 * 60 * 60_000, value: '24h' },
] as const

export type FeedInterval = (typeof FEED_INTERVALS)[number]['value']

export const DEFAULT_INTERVAL: FeedInterval = '1h'

export function intervalMs(value: string | null | undefined): number {
  return (FEED_INTERVALS.find((entry) => entry.value === value) ?? FEED_INTERVALS[2]).ms
}

/** How long a run may hold the per-feed lock before another run may take over. */
export const LOCK_TTL_MS = 15 * 60_000

export const FEEDS_QUEUE = 'feeds'

export const MAX_ITEMS_LIMIT = 50

/** Byte caps enforced while streaming. */
export const FEED_MAX_BYTES = 5 * 1024 * 1024
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024
export const PAGE_MAX_BYTES = 2 * 1024 * 1024

export const FETCH_TIMEOUT_MS = 15_000
export const USER_AGENT = 'ooo-feed-importer/1.0'

/** Only http(s) URLs may be fed to the importer. */
export function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

type DueFeed = {
  enabled?: boolean | null
  fetchInterval?: string | null
  lastRun?: { at?: string | Date | null } | null
  lockedUntil?: string | Date | null
}

/** Enabled, not locked by a running import, and never run or last run at least one interval ago. */
export function isFeedDue(feed: DueFeed, now: Date = new Date()): boolean {
  if (!feed.enabled) return false
  if (feed.lockedUntil && new Date(feed.lockedUntil).getTime() > now.getTime()) return false
  const last = feed.lastRun?.at ? new Date(feed.lastRun.at).getTime() : NaN
  if (Number.isNaN(last)) return true
  return last + intervalMs(feed.fetchInterval) <= now.getTime()
}

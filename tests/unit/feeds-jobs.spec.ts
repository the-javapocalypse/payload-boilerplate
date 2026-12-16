import { describe, expect, it } from 'vitest'

import { FEED_INTERVALS, intervalMs, isFeedDue, isHttpUrl } from '@/feeds/config'
import { canRunJobs, importFeedTask, queueDueFeedsTask } from '@/feeds/jobs'

const now = new Date('2024-06-01T12:00:00Z')
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString()

describe('isFeedDue', () => {
  it('is due when never run', () => {
    expect(isFeedDue({ enabled: true, fetchInterval: '1h' }, now)).toBe(true)
    expect(isFeedDue({ enabled: true, fetchInterval: '1h', lastRun: { at: null } }, now)).toBe(true)
  })
  it('is due only once the interval has passed', () => {
    expect(isFeedDue({ enabled: true, fetchInterval: '1h', lastRun: { at: ago(59 * 60_000) } }, now)).toBe(false)
    expect(isFeedDue({ enabled: true, fetchInterval: '1h', lastRun: { at: ago(60 * 60_000) } }, now)).toBe(true)
    expect(isFeedDue({ enabled: true, fetchInterval: '24h', lastRun: { at: ago(23 * 3_600_000) } }, now)).toBe(false)
    expect(isFeedDue({ enabled: true, fetchInterval: '15m', lastRun: { at: ago(16 * 60_000) } }, now)).toBe(true)
  })
  it('is never due when disabled or locked by a running import', () => {
    expect(isFeedDue({ enabled: false, fetchInterval: '15m' }, now)).toBe(false)
    expect(isFeedDue({ enabled: true, lockedUntil: new Date(now.getTime() + 60_000).toISOString() }, now)).toBe(false)
    expect(isFeedDue({ enabled: true, lockedUntil: new Date(now.getTime() - 60_000).toISOString() }, now)).toBe(true)
  })
  it('falls back to one hour for unknown intervals', () => {
    expect(intervalMs('nope')).toBe(60 * 60_000)
    expect(FEED_INTERVALS.map((entry) => entry.value)).toEqual(['15m', '30m', '1h', '3h', '6h', '12h', '24h'])
  })
})

describe('isHttpUrl', () => {
  it('accepts only http(s) URLs', () => {
    expect(isHttpUrl('https://example.com/feed.xml')).toBe(true)
    expect(isHttpUrl('http://example.com')).toBe(true)
    expect(isHttpUrl('ftp://example.com')).toBe(false)
    expect(isHttpUrl('javascript:alert(1)')).toBe(false)
    expect(isHttpUrl('example.com')).toBe(false)
    expect(isHttpUrl(undefined)).toBe(false)
  })
})

describe('canRunJobs (jobs.access.run)', () => {
  const req = (authorization?: string, user?: { role: string }) =>
    ({ headers: new Headers(authorization ? { authorization } : {}), user: user ?? null }) as never

  it('allows administrators only among logged-in users', () => {
    expect(canRunJobs({ req: req(undefined, { role: 'administrator' }) }, {})).toBe(true)
    expect(canRunJobs({ req: req(undefined, { role: 'editor' }) }, {})).toBe(false)
    expect(canRunJobs({ req: req(undefined, { role: 'author' }) }, {})).toBe(false)
  })
  it('accepts the exact Bearer CRON_SECRET', () => {
    expect(canRunJobs({ req: req('Bearer s3cret') }, { CRON_SECRET: 's3cret' })).toBe(true)
  })
  it('rejects wrong, malformed and missing credentials', () => {
    const env = { CRON_SECRET: 's3cret' }
    expect(canRunJobs({ req: req('Bearer s3cre') }, env)).toBe(false)
    expect(canRunJobs({ req: req('Bearer s3cret2') }, env)).toBe(false)
    expect(canRunJobs({ req: req('s3cret') }, env)).toBe(false)
    expect(canRunJobs({ req: req('Basic s3cret') }, env)).toBe(false)
    expect(canRunJobs({ req: req('Bearer ') }, env)).toBe(false)
    expect(canRunJobs({ req: req() }, env)).toBe(false)
  })
  it('is false for any bearer value when CRON_SECRET is unset or empty', () => {
    expect(canRunJobs({ req: req('Bearer anything') }, {})).toBe(false)
    expect(canRunJobs({ req: req('Bearer ') }, { CRON_SECRET: '' })).toBe(false)
    expect(canRunJobs({ req: req('Bearer undefined') }, {})).toBe(false)
  })
})

describe('task definitions', () => {
  it('importFeed retries twice; queueDueFeeds runs every 15 minutes on the feeds queue', () => {
    expect(importFeedTask.retries).toBe(2)
    expect(queueDueFeedsTask.schedule).toEqual([{ cron: '*/15 * * * *', queue: 'feeds' }])
  })
})

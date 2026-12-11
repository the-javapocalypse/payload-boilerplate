import '../helpers/nextMocks'

import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (task: () => unknown) => void task() }))

import { createRateLimiter, enrich, handleCollect, originAllowed, privacyDrop, RATE_MAX_PER_IP, RATE_MAX_SHARED, type CollectDeps } from '@/analytics/collect'
import { parseAnalyticsSettings } from '@/analytics/config'
import { LIMITS, sanitizeBatch } from '@/analytics/events'
import type { AnalyticsCollector } from '@/analytics/types'

import { makeRequest, TEST_ORIGIN } from '../helpers/routes'

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/120 Safari/537.36'
const NOW = Date.parse('2026-12-10T12:00:00Z')
const event = (extra: Record<string, unknown> = {}) => ({
  name: 'page_viewed',
  pageType: 'home',
  path: '/',
  referrer: 'https://www.google.com/search?q=private',
  sessionId: 's1',
  title: 'Home',
  ts: new Date(NOW).toISOString(),
  v: 1,
  ...extra,
})

function deps(extra: Partial<CollectDeps> = {}) {
  const capture = vi.fn<AnalyticsCollector['capture']>(async () => undefined)
  const collector: AnalyticsCollector = { capture, enabled: true, id: 'test' }
  const base: CollectDeps = {
    allowedOrigins: [],
    clientIp: () => '203.0.113.7',
    collector,
    now: () => NOW,
    rateLimiter: createRateLimiter(),
    settings: parseAnalyticsSettings({ ANALYTICS_PROVIDER: 'demo' }),
    ...extra,
  }
  return { capture, deps: base }
}

const post = (body: unknown, headers: Record<string, string> = {}) =>
  makeRequest('/next/events', {
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'content-type': 'text/plain', origin: TEST_ORIGIN, 'user-agent': UA, ...headers },
    method: 'POST',
  })

describe('collect endpoint logic', () => {
  it('validates, enriches and hands events to the collector with the client IP', async () => {
    const { capture, deps: d } = deps()
    const res = await handleCollect(post({ events: [event(), { junk: true }] }), d)
    expect(res.status).toBe(204)
    expect(res.headers.get('cache-control')).toBe('no-store')
    await vi.waitFor(() => expect(capture).toHaveBeenCalled())
    const [events, context] = capture.mock.calls[0]
    expect(context).toEqual({ ip: '203.0.113.7', origin: TEST_ORIGIN, userAgent: UA })
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ deviceType: 'desktop', receivedAt: new Date(NOW).toISOString(), referrerHost: 'google.com', trafficSource: 'search' })
    // The full referrer (with its query string) never reaches a collector.
    expect(events[0]).not.toHaveProperty('referrer')
  })

  it('is a 404 when collection is off', async () => {
    const { deps: d } = deps({ settings: parseAnalyticsSettings({}) })
    expect((await handleCollect(post({ events: [event()] }), d)).status).toBe(404)
  })

  it('enforces the origin allowlist', async () => {
    const { capture, deps: d } = deps({ allowedOrigins: ['https://cms.example.com'] })
    expect((await handleCollect(post({ events: [event()] }, { origin: 'https://evil.test' }), d)).status).toBe(403)
    expect((await handleCollect(post({ events: [event()] }, { origin: 'https://cms.example.com' }), d)).status).toBe(204)
    const noOrigin = makeRequest('/next/events', { body: '{}', headers: { 'user-agent': UA }, method: 'POST' })
    expect(originAllowed(noOrigin, [])).toBe(false)
    const sameSite = makeRequest('/next/events', { body: '{}', headers: { 'sec-fetch-site': 'same-origin' }, method: 'POST' })
    expect(originAllowed(sameSite, [])).toBe(true)
    await vi.waitFor(() => expect(capture).toHaveBeenCalledTimes(1))
  })

  it.each([
    [{ 'sec-gpc': '1' }, 'gpc'],
    [{ dnt: '1' }, 'dnt'],
    [{ cookie: 'payload-token=abc' }, 'signed-in'],
    [{ cookie: 'a=b; __prerender_bypass=1' }, 'draft'],
    [{ 'user-agent': 'Googlebot/2.1' }, 'bot'],
  ])('drops %j silently (%s)', async (headers, reason) => {
    const { capture, deps: d } = deps()
    const req = post({ events: [event()] }, headers)
    expect(privacyDrop(req.headers, d.settings, 'payload-token')).toBe(reason)
    expect((await handleCollect(req, d)).status).toBe(204)
    expect(capture).not.toHaveBeenCalled()
  })

  it('honours DNT only when configured to', () => {
    const settings = parseAnalyticsSettings({ ANALYTICS_PROVIDER: 'demo', ANALYTICS_RESPECT_DNT: 'false' })
    expect(privacyDrop(new Headers({ dnt: '1', 'user-agent': UA }), settings, 'payload-token')).toBeNull()
  })

  it('rejects oversized, malformed and overlong batches', async () => {
    const { capture, deps: d } = deps()
    expect((await handleCollect(post({ events: [] }, { 'content-length': String(LIMITS.bodyBytes + 1) }), d)).status).toBe(413)
    expect((await handleCollect(post(`{"events":["${'x'.repeat(LIMITS.bodyBytes)}"]}`), d)).status).toBe(413)
    expect((await handleCollect(post('not json'), d)).status).toBe(400)
    expect((await handleCollect(post({ nope: 1 }), d)).status).toBe(400)
    const tooMany = await handleCollect(post({ events: new Array(LIMITS.eventsPerBatch + 1).fill(event()) }), d)
    expect(tooMany.status).toBe(400)
    expect(await tooMany.text()).toBe('Too many events')
    expect((await handleCollect(post({ events: [{ bad: 1 }] }), d)).status).toBe(204)
    expect(capture).not.toHaveBeenCalled()
  })

  it('does not call a disabled collector', async () => {
    const { capture, deps: d } = deps()
    d.collector = { ...d.collector, enabled: false }
    expect((await handleCollect(post({ events: [event()] }), d)).status).toBe(204)
    expect(capture).not.toHaveBeenCalled()
  })

  it('rate limits per IP and for the shared unknown-IP bucket', async () => {
    const limiter = createRateLimiter(1000)
    expect(limiter.hit('a', 2, 0)).toBe(0)
    expect(limiter.hit('a', 2, 10)).toBe(0)
    expect(limiter.hit('a', 2, 20)).toBe(1)
    expect(limiter.hit('a', 2, 1001)).toBe(0)
    const { deps: d } = deps()
    for (let i = 0; i < RATE_MAX_PER_IP; i++) await handleCollect(post({ events: [] }), d)
    const limited = await handleCollect(post({ events: [] }), d)
    expect(limited.status).toBe(429)
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0)
    const shared = deps({ clientIp: () => null })
    const keys: string[] = []
    shared.deps.rateLimiter = { hit: (key, max) => (keys.push(`${key}:${max}`), 0) }
    await handleCollect(post({ events: [] }), shared.deps)
    expect(keys).toEqual([`shared:${RATE_MAX_SHARED}`])
  })

  it('evicts old buckets when the table is full', () => {
    const limiter = createRateLimiter(10)
    for (let i = 0; i < 10_000; i++) limiter.hit(`k${i}`, 5, 0)
    expect(limiter.hit('fresh', 5, 100)).toBe(0)
    for (let i = 0; i < 10_000; i++) limiter.hit(`m${i}`, 5, 200)
    expect(limiter.hit('again', 5, 205)).toBe(0)
  })

  it('logs collector failures and survives unreadable bodies', async () => {
    const logger = { error: vi.fn() }
    const { deps: d } = deps({ defer: (task) => void task(), logger })
    d.collector = { capture: async () => Promise.reject(new Error('down')), enabled: true, id: 'x' }
    await handleCollect(post({ events: [event()] }), d)
    await vi.waitFor(() => expect(logger.error).toHaveBeenCalledWith('[analytics] capture failed: down'))
    const broken = post('{}')
    vi.spyOn(broken, 'text').mockRejectedValue(new Error('aborted'))
    expect((await handleCollect(broken, d)).status).toBe(400)
  })

  it('enriches non-page events with the device only', () => {
    const batch = sanitizeBatch({ events: [{ ...event(), articleId: '1', depth: 25, name: 'article_scroll_depth', viewId: 'v' }] }, NOW) as Extract<ReturnType<typeof sanitizeBatch>, { ok: true }>
    const [enriched] = enrich(batch, { now: NOW, origin: TEST_ORIGIN, userAgent: 'iPhone Mobile' })
    expect(enriched).toMatchObject({ deviceType: 'mobile', name: 'article_scroll_depth' })
    expect(enriched).not.toHaveProperty('trafficSource')
  })
})

describe('POST /next/events route', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('is off by default and accepts events with a provider', async () => {
    const { POST } = await import('@/app/(frontend)/next/events/route')
    expect((await POST(post({ events: [event()] }))).status).toBe(404)
    vi.stubEnv('ANALYTICS_PROVIDER', 'demo')
    expect((await POST(post({ events: [event()] }))).status).toBe(204)
    expect((await POST(post({ events: [event()] }, { origin: 'https://evil.test' }))).status).toBe(403)
  })
})

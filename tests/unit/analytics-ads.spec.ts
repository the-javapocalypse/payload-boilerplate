import { describe, expect, it, vi } from 'vitest'

import { handleCollect, createRateLimiter, enrich } from '@/analytics/collect'
import { payloadContentDirectory } from '@/analytics/content'
import { adStats, emptyData } from '@/analytics/empty'
import { AD_EVENT_NAMES, EVENT_NAMES, sanitizeBatch, sanitizeEvent, type AdEvent } from '@/analytics/events'
import { composeProviders } from '@/analytics/providers/composite'
import { createDemoProvider } from '@/analytics/providers/demo'
import { createNoopProvider } from '@/analytics/providers/noop'
import { createPosthogProvider } from '@/analytics/providers/posthog'
import * as Q from '@/analytics/providers/posthog/hogql'
import { toPosthogItem } from '@/analytics/providers/posthog/mapping'
import { buildQuery } from '@/analytics/range'
import { createAnalyticsService } from '@/analytics/service'
import { PARTIAL_KEY, WIDGET_METHODS, type AdPerformance } from '@/analytics/types'

import { CREATIVES, directory, POSTHOG_CONFIG, posthogFetch } from '../helpers/analytics'
import { fakeUser } from '../helpers/users'

const NOW = Date.parse('2026-12-10T12:00:00Z')
const q = buildQuery({ limit: 10, range: '30d' }, NOW)
const base = { path: '/posts/a', sessionId: 'sess1', ts: '2026-12-10T11:59:00.000Z', v: 1 }
const ad = { ...base, creativeId: 'c1', mediaType: 'image', name: 'ad_impression', placementKey: 'block:b9', region: 'block', slotType: 'banner300x250' }

describe('ad events: validation', () => {
  it('is additive: schema v1 and the four names are in the vocabulary', () => {
    expect(AD_EVENT_NAMES).toEqual(['ad_impression', 'ad_click', 'ad_video_start', 'ad_video_complete'])
    for (const name of AD_EVENT_NAMES) expect(EVENT_NAMES).toContain(name)
    expect(EVENT_NAMES).toContain('page_viewed')
  })

  it.each(AD_EVENT_NAMES)('accepts %s and keeps only known fields', (name) => {
    expect(sanitizeEvent({ ...ad, evil: 'x', name }, NOW)).toEqual({
      creativeId: 'c1',
      mediaType: 'image',
      name,
      pageType: 'other',
      path: '/posts/a',
      placementKey: 'block:b9',
      region: 'block',
      sessionId: 'sess1',
      slotType: 'banner300x250',
      ts: '2026-12-10T11:59:00.000Z',
      v: 1,
    })
  })

  it('accepts every placement key form', () => {
    for (const placementKey of ['abc123', 'block:64b0c0ffee', 'inread:2', 'interstitial']) {
      expect(sanitizeEvent({ ...ad, placementKey }, NOW)).toMatchObject({ placementKey })
    }
  })

  it('drops events with bad ids or enums', () => {
    const bad: Record<string, unknown>[] = [
      { creativeId: 'a b' },
      { creativeId: '<script>' },
      { creativeId: '' },
      { creativeId: undefined },
      { creativeId: 'x'.repeat(65) },
      { placementKey: 'block:' },
      { placementKey: 'a:b:c' },
      { placementKey: 'block:a b' },
      { placementKey: "x'; DROP" },
      { placementKey: 'x'.repeat(101) },
      { slotType: 'banner 300' },
      { slotType: undefined },
      { region: 'footer' },
      { region: undefined },
      { mediaType: 'audio' },
      { mediaType: 3 },
      { name: 'ad_hover' },
    ]
    for (const patch of bad) expect(sanitizeEvent({ ...ad, ...patch }, NOW)).toBeNull()
    const result = sanitizeBatch({ events: [ad, { ...ad, region: 'nope' }, { ...ad, creativeId: '!' }] }, NOW)
    expect(result).toMatchObject({ dropped: 2, ok: true })
  })

  it('collects ad events through the endpoint like any other', async () => {
    const capture = vi.fn(async () => undefined)
    const response = await handleCollect(
      new Request('https://site.test/next/events', { body: JSON.stringify({ events: [ad] }), headers: { origin: 'https://site.test', 'user-agent': 'Mozilla/5.0 Chrome' }, method: 'POST' }),
      {
        allowedOrigins: [],
        clientIp: () => null,
        collector: { capture, enabled: true, id: 't' },
        rateLimiter: createRateLimiter(),
        settings: { collect: true, consent: 'cookieless', providers: ['demo'], respectDnt: true } as never,
      },
    )
    expect(response.status).toBe(204)
    await Promise.resolve()
    expect(capture).toHaveBeenCalledTimes(1)
    const batch = sanitizeBatch({ events: [ad] }, NOW)
    expect(batch.ok && enrich(batch, { now: NOW, origin: 'https://site.test', userAgent: 'x' })[0]).toMatchObject({ creativeId: 'c1', deviceType: expect.any(String) })
  })
})

describe('ad events: unknown creatives', () => {
  const run = async (events: unknown[], knownCreativeIds: (() => Promise<ReadonlySet<string>>) | undefined, logger?: { error: (m: string) => void }) => {
    const capture = vi.fn(async () => undefined)
    const response = await handleCollect(
      new Request('https://site.test/next/events', { body: JSON.stringify({ events }), headers: { origin: 'https://site.test', 'user-agent': 'Mozilla/5.0 Chrome' }, method: 'POST' }),
      {
        allowedOrigins: [],
        clientIp: () => null,
        collector: { capture, enabled: true, id: 't' },
        knownCreativeIds,
        logger,
        rateLimiter: createRateLimiter(),
        settings: { collect: true, consent: 'cookieless', providers: ['demo'], respectDnt: true } as never,
      },
    )
    expect(response.status).toBe(204)
    await Promise.resolve()
    return capture.mock.calls.flatMap((call) => (call as unknown as [{ creativeId?: string; name: string }[]])[0])
  }
  const pageView = { ...base, name: 'page_viewed', pageType: 'home', title: 'Home' }

  it('drops ad events for creatives that do not exist and keeps the others, including other event types', async () => {
    const known = vi.fn(async () => new Set(['c1']) as ReadonlySet<string>)
    const sent = await run([ad, { ...ad, creativeId: 'nope' }, pageView, { ...ad, creativeId: 'nope', name: 'ad_click' }], known)
    expect(sent.map((event) => `${event.name}:${event.creativeId ?? ''}`)).toEqual(['ad_impression:c1', 'page_viewed:'])
    expect(known).toHaveBeenCalledTimes(1)
  })

  it('does not look anything up (or capture) when only unknown ad events are sent, and skips the lookup without ad events', async () => {
    const known = vi.fn(async () => new Set<string>() as ReadonlySet<string>)
    expect(await run([ad], known)).toEqual([])
    known.mockClear()
    expect((await run([pageView], known)).map((event) => event.name)).toEqual(['page_viewed'])
    expect(known).not.toHaveBeenCalled()
  })

  it('drops ad events (and logs) when the lookup fails, keeps other events', async () => {
    const error = vi.fn()
    const sent = await run([ad, pageView], async () => Promise.reject(new Error('db down')), { error })
    expect(sent.map((event) => event.name)).toEqual(['page_viewed'])
    expect(error).toHaveBeenCalledWith(expect.stringContaining('db down'))
  })

  it('accepts every ad event when no lookup is configured', async () => {
    expect(await run([ad], undefined)).toHaveLength(1)
  })
})

describe('ad events: PostHog mapping', () => {
  it('maps each event under its own name with flat ad_ properties', () => {
    for (const name of AD_EVENT_NAMES) {
      const event = { ...(sanitizeEvent({ ...ad, name }, NOW) as AdEvent), deviceType: 'mobile' as const, receivedAt: 'x' }
      const item = toPosthogItem(event, { ip: null, origin: 'https://site.test', userAgent: '' })
      expect(item).toMatchObject({
        distinct_id: 'sess1',
        event: name,
        properties: {
          $process_person_profile: false,
          $pathname: '/posts/a',
          ad_creative_id: 'c1',
          ad_media_type: 'image',
          ad_placement_key: 'block:b9',
          ad_region: 'block',
          ad_slot_type: 'banner300x250',
          device_type: 'mobile',
        },
      })
    }
  })
})

describe('HogQL for ads', () => {
  it('builds bounded, window-limited queries with fixed columns', () => {
    for (const built of [Q.adCreativesQuery(q), Q.adTotalsQuery(q), Q.adPlacementsQuery(q), Q.adSeriesQuery(q)]) {
      expect(built.sql).toContain("timestamp >= toDateTime('")
      expect(built.sql).toContain("timestamp < toDateTime('")
      expect(built.sql).toMatch(/LIMIT \d+\s*$/)
      expect(built.sql).toContain('ad_impression')
      expect(built.name).toMatch(/^site-analytics: ad /)
    }
    // HogQL's toDate takes ONE argument; a timezone argument makes PostHog reject the whole query.
    for (const built of [Q.adSeriesQuery(q), Q.overviewSeriesQuery(q)]) {
      expect(built.sql).toContain("toDate(toTimeZone(timestamp, 'UTC'))")
      expect(built.sql).not.toMatch(/toDate\(timestamp,/)
    }
    const creatives = Q.adCreativesQuery(q)
    expect(creatives.sql).toContain('GROUP BY creative_id')
    expect(creatives.sql).toContain('ORDER BY impressions DESC')
    expect(creatives.sql).toContain("countIf(event = 'ad_video_complete') AS video_completions")
    expect(creatives.columns).toEqual(['creative_id', 'media_type', 'impressions', 'clicks', 'video_starts', 'video_completions'])
    const totals = Q.adTotalsQuery(q)
    expect(totals.sql).not.toContain('GROUP BY')
    expect(totals.sql).toContain("event IN ('ad_impression', 'ad_click', 'ad_video_start', 'ad_video_complete')")
    expect(totals.sql).toContain(Q.windowWhere(q.range))
    expect(totals.columns).toEqual(['impressions', 'clicks', 'video_starts', 'video_completions'])
    expect(Q.adPlacementsQuery(q).sql).toContain('GROUP BY placement_key, slot_type, region')
    expect(Q.adSeriesQuery(q).sql).toContain("event IN ('ad_impression', 'ad_click')")
  })
})

describe('adPerformance widget', () => {
  it('is registered and empty data is valid', () => {
    expect(WIDGET_METHODS.adPerformance).toBe('getAdPerformance')
    const empty = emptyData('adPerformance', q)
    expect(empty).toMatchObject({ creatives: [], placements: [], totals: { clicks: 0, ctr: null, impressions: 0 } })
    expect(empty.impressionSeries).toHaveLength(q.range.days)
    expect(adStats({ clicks: 1, impressions: 4, videoCompletions: 1, videoStarts: 2 })).toEqual({ clicks: 1, completionRate: 0.5, ctr: 0.25, impressions: 4, videoCompletions: 1, videoStarts: 2 })
  })

  it('noop and composite answer it', async () => {
    const noop = createNoopProvider()
    expect(await noop.query.getAdPerformance(q)).toEqual(emptyData('adPerformance', q))
    const composed = composeProviders({ collectors: [noop.collector], query: createDemoProvider({ content: directory(undefined, CREATIVES), now: () => NOW }).query })
    expect((await composed.query.getAdPerformance(q)).creatives.length).toBe(2)
  })

  it('PostHog maps rows to per-creative and per-placement stats with daily series', async () => {
    const provider = createPosthogProvider({ config: POSTHOG_CONFIG, fetch: posthogFetch() }).query
    const data = await provider.getAdPerformance(q)
    // Totals come from the aggregate query, not from the (limited) creative rows.
    expect(data.totals).toEqual({ clicks: 30, completionRate: 0.2969, ctr: 0.02, impressions: 1500, videoCompletions: 95, videoStarts: 320 })
    expect(data.creatives[0]).toMatchObject({ clicks: 25, creative: { id: 'c1', name: 'c1' }, ctr: 0.025, impressions: 1000, mediaType: 'image' })
    expect(data.creatives[1]).toMatchObject({ completionRate: 0.3, mediaType: 'video', videoStarts: 300 })
    expect(data.placements[1]).toMatchObject({ placementKey: 'block:b9', region: 'block', slotType: 'banner970x250' })
    expect(data.impressionSeries).toHaveLength(q.range.days)
    expect(data.impressionSeries.find((p) => p.date === '2026-12-09')?.value).toBe(70)
    expect(data.clickSeries.find((p) => p.date === '2026-12-09')?.value).toBe(3)
    expect(data).not.toHaveProperty(PARTIAL_KEY)
  })

  it('PostHog marks partial when a secondary query fails, and handles no rows', async () => {
    const failing = createPosthogProvider({
      config: POSTHOG_CONFIG,
      fetch: posthogFetch({ 'site-analytics: ad placements': () => new Response('', { status: 500 }) }),
    }).query
    expect(await failing.getAdPerformance(q)).toMatchObject({ [PARTIAL_KEY]: true, placements: [] })
    const none = createPosthogProvider({
      config: POSTHOG_CONFIG,
      fetch: posthogFetch({ 'site-analytics: ad creatives': [], 'site-analytics: ad placements': [], 'site-analytics: ad series': [], 'site-analytics: ad totals': [] }),
    }).query
    expect(await none.getAdPerformance(q)).toMatchObject({ creatives: [], totals: { impressions: 0 } })
  })

  it('demo: deterministic sample data from the real creatives, consistent totals', async () => {
    const make = (now: number) => createDemoProvider({ content: directory(undefined, CREATIVES), now: () => now }).query
    const a = await make(NOW).getAdPerformance(q)
    expect(a).toEqual(await make(NOW + 1000).getAdPerformance(q))
    // Disabled creatives are not part of the sample.
    expect(a.creatives.map((c) => c.creative.id).sort()).toEqual(['c1', 'c2'])
    expect(a.creatives.find((c) => c.creative.id === 'c1')).toMatchObject({ mediaType: 'image', videoStarts: 0 })
    const video = a.creatives.find((c) => c.creative.id === 'c2')!
    expect(video.videoStarts).toBeGreaterThan(0)
    expect(video.videoCompletions).toBeLessThanOrEqual(video.videoStarts)
    expect(a.creatives[0].impressions).toBeGreaterThanOrEqual(a.creatives[1].impressions)
    const sum = (rows: { impressions: number; clicks: number }[], key: 'impressions' | 'clicks') => rows.reduce((n, r) => n + r[key], 0)
    for (const key of ['impressions', 'clicks'] as const) {
      expect(sum(a.creatives, key)).toBe(a.totals[key])
      expect(sum(a.placements, key)).toBe(a.totals[key])
    }
    expect(a.impressionSeries.reduce((n, p) => n + p.value, 0)).toBe(a.totals.impressions)
    expect(a.clickSeries.reduce((n, p) => n + p.value, 0)).toBe(a.totals.clicks)
    expect(a.impressionSeries).toHaveLength(q.range.days)
    expect(a.totals.ctr).toBeGreaterThan(0)
    expect(a.totals.ctr).toBeLessThan(0.1)
    expect(a.placements.every((p) => p.placementKey && p.slotType && p.region)).toBe(true)
    expect(a.placements.map((p) => p.impressions)).toEqual([...a.placements.map((p) => p.impressions)].sort((x, y) => y - x))
  })

  it('demo: empty without creatives (or without a creative directory)', async () => {
    for (const content of [directory(), { listArticles: async () => [] }]) {
      const data = await createDemoProvider({ content, now: () => NOW }).query.getAdPerformance(q)
      expect(data).toEqual(emptyData('adPerformance', q))
    }
  })
})

describe('service: creative names', () => {
  const admin = fakeUser('administrator')
  const provider = createPosthogProvider({ config: POSTHOG_CONFIG, fetch: posthogFetch() }).query

  it('joins names and admin links from ad-creatives; deleted creatives keep their id', async () => {
    const service = createAnalyticsService({ content: directory(undefined, CREATIVES), now: () => NOW, provider })
    const result = await service.run('adPerformance', q, admin)
    expect(result.status).toBe('ok')
    const [one, gone] = (result.data as AdPerformance).creatives
    expect(one.creative).toEqual({ adminUrl: '/admin/collections/ad-creatives/c1', id: 'c1', name: 'Spring banner' })
    expect(gone.creative).toEqual({ deleted: true, id: 'gone', name: 'gone' })
  })

  it('keeps ids when the directory fails or cannot list creatives, and enforces access', async () => {
    const broken = createAnalyticsService({ content: { listArticles: async () => [], listCreatives: async () => Promise.reject(new Error('db')) }, provider })
    expect(((await broken.run('adPerformance', q, admin)).data as AdPerformance).creatives[0].creative.name).toBe('c1')
    const plain = createAnalyticsService({ content: { listArticles: async () => [] }, provider })
    expect(((await plain.run('adPerformance', q, admin)).data as AdPerformance).creatives[0].creative.name).toBe('c1')
    expect((await plain.run('adPerformance', q, fakeUser('author'))).status).toBe('forbidden')
    expect((await plain.run('adPerformance', q, null)).data).toBeNull()
  })

  it('uses the shared analytics cache tag', async () => {
    const cache = vi.fn(async (_key: string[], _tags: string[], fn: () => Promise<unknown>) => fn())
    await createAnalyticsService({ cache: cache as never, provider }).run('adPerformance', q, admin)
    expect((cache.mock.calls[0] as unknown[])[1]).toContain('analytics')
  })
})

describe('payload content directory: creatives', () => {
  it('maps ad-creatives docs (media type from the mime type, slot type names)', async () => {
    const find = vi.fn(async () => ({
      docs: [
        { enabled: true, id: 'v', media: { mimeType: 'video/mp4' }, name: 'Film', slotTypes: [{ name: 'banner300x250' }, 'rawid'] },
        { enabled: false, id: 'i', media: 'rawid', name: '', slotTypes: null },
      ],
    }))
    const dir = payloadContentDirectory({ find } as never)
    expect(await dir.listCreatives!()).toEqual([
      { enabled: true, id: 'v', mediaType: 'video', name: 'Film', slotTypes: ['banner300x250'] },
      { enabled: false, id: 'i', mediaType: 'image', name: 'Untitled', slotTypes: [] },
    ])
    await dir.listCreatives!()
    expect(find).toHaveBeenCalledTimes(1)
    expect((find.mock.calls[0] as unknown[])[0]).toMatchObject({ collection: 'ad-creatives', pagination: false })
    const failing = payloadContentDirectory({ find: async () => Promise.reject(new Error('x')) } as never)
    expect(await failing.listCreatives!()).toEqual([])
  })
})

import { describe, expect, it, vi } from 'vitest'

import type { CollectedEvent } from '@/analytics/events'
import { buildQuery } from '@/analytics/range'
import { canCapture, canQuery, DEFAULT_POSTHOG_HOST, deriveApiHost, parsePosthogConfig, posthogQueryStatus } from '@/analytics/providers/posthog/config'
import * as Q from '@/analytics/providers/posthog/hogql'
import { createLimiter, runHogQL, sendBatch } from '@/analytics/providers/posthog/http'
import { num, toRows } from '@/analytics/providers/posthog'
import { termKey, toPosthogItem } from '@/analytics/providers/posthog/mapping'
import { AnalyticsProviderError } from '@/analytics/types'

import { POSTHOG_CONFIG } from '../helpers/analytics'

const NOW = Date.parse('2026-12-10T12:00:00Z')
const q = buildQuery({ limit: 5, range: '7d' }, NOW)

describe('config', () => {
  it('defaults to EU cloud and derives the API host', () => {
    const config = parsePosthogConfig({})
    expect(config).toEqual({ apiHost: 'https://eu.posthog.com', host: DEFAULT_POSTHOG_HOST, personalKey: '', projectId: '', projectKey: '' })
    expect(canCapture(config)).toBe(false)
    expect(canQuery(config)).toBe(false)
    expect(deriveApiHost('https://us.i.posthog.com')).toBe('https://us.posthog.com')
    expect(deriveApiHost('https://ph.example.com')).toBe('https://ph.example.com')
  })

  it('reads keys, aliases and self-hosted URLs', () => {
    const config = parsePosthogConfig({
      NEXT_PUBLIC_POSTHOG_KEY: 'phc_alias',
      POSTHOG_HOST: 'https://ph.example.com/',
      POSTHOG_PERSONAL_API_KEY: ' phx_1 ',
      POSTHOG_PROJECT_ID: '42',
    })
    expect(config).toEqual({ apiHost: 'https://ph.example.com', host: 'https://ph.example.com', personalKey: 'phx_1', projectId: '42', projectKey: 'phc_alias' })
    expect(posthogQueryStatus(config)).toEqual({ configured: true })
    expect(parsePosthogConfig({ POSTHOG_HOST: 'ftp://x', POSTHOG_PROJECT_ID: 'abc' })).toMatchObject({ host: DEFAULT_POSTHOG_HOST, projectId: '' })
    expect(parsePosthogConfig({ POSTHOG_API_HOST: 'https://us.posthog.com', POSTHOG_HOST: 'not a url' }).apiHost).toBe('https://us.posthog.com')
    const missing = posthogQueryStatus(parsePosthogConfig({ POSTHOG_PROJECT_ID: '1' }))
    expect(missing.setup?.[0]).toContain('POSTHOG_PERSONAL_API_KEY')
    expect(missing.setup?.[0]).not.toContain('POSTHOG_PROJECT_ID')
  })
})

describe('HogQL builders', () => {
  it('escapes literals and validates inputs', () => {
    expect(Q.str("it's \\ fine")).toBe("'it\\'s \\\\ fine'")
    expect(Q.dt('2026-12-03T00:00:00.000Z')).toBe("toDateTime('2026-12-03 00:00:00', 'UTC')")
    expect(() => Q.dt("2026'); DROP")).toThrow('Invalid ISO')
    expect(() => Q.safeValue("a' OR '1")).toThrow('Invalid filter')
    expect(Q.int(1e9)).toBe(Q.MAX_ROWS)
    expect(Q.int(-5)).toBe(1)
    expect(() => Q.int(NaN)).toThrow()
  })

  it('bounds every query by time and LIMIT', () => {
    const builders = [
      Q.overviewTotalsQuery(q),
      Q.overviewSeriesQuery(q),
      Q.topContentQuery(q),
      Q.totalArticleViewsQuery(q),
      Q.trendingQuery(q, 5),
      Q.engagementSummaryQuery(q),
      Q.engagementItemsQuery(q, 5),
      Q.journeyQuery(q, '1'),
      Q.transitionsQuery(q),
      Q.articleLabelsQuery(q, ['1', '2']),
      Q.coReadingQuery(q),
      Q.articleSessionsQuery(q),
      Q.trafficSourcesQuery(q),
      Q.locationsQuery(q),
      Q.categoriesQuery(q),
      Q.interestsQuery(q, 'category'),
      Q.interestsQuery(q, 'tag'),
      Q.adCreativesQuery(q),
      Q.adTotalsQuery(q),
      Q.adPlacementsQuery(q),
      Q.adSeriesQuery(q),
    ]
    for (const built of builders) {
      expect(built.name).toMatch(/^site-analytics: /)
      expect(built.sql).toContain("timestamp >= toDateTime('")
      expect(built.sql).toMatch(/LIMIT \d+\s*$/)
      expect(built.columns.length).toBeGreaterThan(0)
    }
    expect(new Set(builders.map((b) => b.name)).size).toBe(builders.length)
  })

  it('compares the current window with the previous one', () => {
    const sql = Q.trendingQuery(q, 7).sql
    expect(sql).toContain("timestamp >= toDateTime('2026-11-27 00:00:00', 'UTC')")
    expect(sql).toContain("countIf(timestamp >= toDateTime('2026-12-04 00:00:00', 'UTC')) AS views")
    expect(sql).toContain('HAVING views >= 7 AND views > previous_views')
    expect(sql).toContain('ORDER BY (views + 1) / (previous_views + 1) DESC')
  })

  it('applies category and article filters safely', () => {
    const filtered = buildQuery({ category: 'travel', postId: '12', range: '7d' }, NOW)
    expect(Q.topContentQuery(filtered).sql).toContain("position(categories_key, '|travel|') > 0 AND article_id = '12'")
    expect(Q.totalArticleViewsQuery(filtered).sql).toContain("position(toString(properties.article_categories_key), '|travel|') > 0")
    expect(Q.categoriesQuery(filtered).sql).toContain("WHERE category = 'travel'")
    expect(Q.categoriesQuery(q).sql).not.toContain('WHERE category')
    expect(Q.coReadingQuery(filtered).sql).toContain("a.article_id = '12' AND b.article_id != a.article_id")
    expect(Q.coReadingQuery(q).sql).toContain('a.article_id < b.article_id')
    expect(Q.articleLabelsQuery(q, []).sql).toContain("IN ('')")
    expect(() => Q.journeyQuery(q, "1' OR 1=1 --")).toThrow()
  })

  it('uses window functions for journeys and the interest weighting', () => {
    expect(Q.journeyQuery(q, '5').sql).toContain("lagInFrame(article_id, 1, '') OVER (PARTITION BY session_id ORDER BY ts ASC")
    expect(Q.transitionsQuery(q).sql).toContain("WHERE next_id != '' AND next_id != article_id")
    expect(Q.interestsQuery(q, 'tag').sql).toContain('sum(least(seconds, 600) / 60 * (0.5 + depth / 200)) AS score')
    expect(Q.interestsQuery(q, 'tag').sql).toContain("splitByChar('|', tags_key)")
    expect(Q.perViewSql(q.range)).toContain('HAVING viewed > 0')
  })
})

describe('HTTP', () => {
  const request = { name: 'test', sql: 'SELECT 1' }

  it('returns rows and maps them by column', async () => {
    const fetchMock = vi.fn(async () => Response.json({ results: [[1, 'a'], 'junk'] }))
    const rows = await runHogQL(POSTHOG_CONFIG, request, fetchMock)
    expect(rows).toEqual([[1, 'a']])
    expect(toRows(['n', 's'], rows)).toEqual([{ n: 1, s: 'a' }])
    expect(num('3')).toBe(3)
    expect(num(null)).toBe(0)
    expect(num('x')).toBe(0)
  })

  it.each([
    [new Response('', { headers: { 'retry-after': '30' }, status: 429 }), 'rate_limited', 30],
    [new Response('', { headers: { 'retry-after': new Date(Date.now() + 60_000).toUTCString() }, status: 429 }), 'rate_limited', 60],
    [new Response('', { headers: { 'retry-after': 'soon' }, status: 429 }), 'rate_limited', undefined],
    [new Response('', { status: 429 }), 'rate_limited', undefined],
    [new Response('', { status: 401 }), 'auth', undefined],
    [new Response('', { status: 403 }), 'auth', undefined],
    [new Response('', { status: 502 }), 'unavailable', undefined],
    [new Response('', { status: 400 }), 'bad_response', undefined],
    [new Response('not json', { status: 200 }), 'bad_response', undefined],
    [Response.json({ error: 'x' }), 'bad_response', undefined],
  ])('maps %s to %s', async (response, code, retryAfter) => {
    const error = await runHogQL(POSTHOG_CONFIG, request, async () => response).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(AnalyticsProviderError)
    expect((error as AnalyticsProviderError).code).toBe(code)
    if (retryAfter === undefined) expect((error as AnalyticsProviderError).retryAfter).toBeUndefined()
    else expect(Math.abs(((error as AnalyticsProviderError).retryAfter ?? 0) - retryAfter)).toBeLessThanOrEqual(1)
  })

  it('maps network failures and timeouts', async () => {
    const timeout = Object.assign(new Error('t'), { name: 'TimeoutError' })
    await expect(runHogQL(POSTHOG_CONFIG, request, async () => Promise.reject(timeout))).rejects.toMatchObject({ code: 'timeout' })
    await expect(runHogQL(POSTHOG_CONFIG, request, async () => Promise.reject(new TypeError('fetch failed')))).rejects.toMatchObject({ code: 'unavailable' })
    await expect(sendBatch(POSTHOG_CONFIG, [{ distinct_id: 'a', event: 'e', properties: {}, timestamp: 'x' }], async () => Promise.reject(timeout))).rejects.toMatchObject({ code: 'timeout' })
    await expect(sendBatch(POSTHOG_CONFIG, [{ distinct_id: 'a', event: 'e', properties: {}, timestamp: 'x' }], async () => new Response('', { status: 429 }))).rejects.toMatchObject({ code: 'rate_limited' })
  })

  it('skips empty batches', async () => {
    const fetchMock = vi.fn()
    await sendBatch(POSTHOG_CONFIG, [], fetchMock)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('limits concurrency', async () => {
    const run = createLimiter(2)
    let active = 0
    let peak = 0
    const task = () =>
      run(async () => {
        active++
        peak = Math.max(peak, active)
        await new Promise((r) => setTimeout(r, 5))
        active--
        return active
      })
    await Promise.all([task(), task(), task(), task(), task()])
    expect(peak).toBe(2)
    await expect(run(async () => Promise.reject(new Error('x')))).rejects.toThrow('x')
    expect(await run(async () => 'ok')).toBe('ok')
  })
})

describe('event mapping', () => {
  const ctx = { ip: null, origin: 'https://site.test', userAgent: 'UA' }
  const common = { deviceType: 'mobile' as const, pageType: 'article' as const, path: '/posts/a', receivedAt: 'r', sessionId: 's1', ts: '2026-12-10T00:00:00.000Z', v: 1 as const }

  it('maps page views with traffic fields and disables GeoIP without an IP', () => {
    const item = toPosthogItem(
      { ...common, name: 'page_viewed', previousPath: '/', referrerHost: 'google.com', title: 'A', trafficSource: 'search', utm: { campaign: 'c', source: 'news' } },
      ctx,
    )
    expect(item).toEqual({
      distinct_id: 's1',
      event: 'page_viewed',
      properties: {
        $current_url: 'https://site.test/posts/a',
        $geoip_disable: true,
        $lib: 'site-collect',
        $pathname: '/posts/a',
        $process_person_profile: false,
        $referring_domain: 'google.com',
        $session_id: 's1',
        device_type: 'mobile',
        page_title: 'A',
        page_type: 'article',
        previous_path: '/',
        referrer_host: 'google.com',
        schema_v: 1,
        traffic_source: 'search',
        utm_campaign: 'c',
        utm_source: 'news',
      },
      timestamp: '2026-12-10T00:00:00.000Z',
    })
    expect(toPosthogItem({ ...common, name: 'page_viewed', title: '' } as CollectedEvent, ctx).properties.traffic_source).toBe('direct')
  })

  it('maps article events', () => {
    const viewed = toPosthogItem(
      {
        ...common,
        article: { categories: [{ name: 'T', slug: 'tra|vel' }], id: '1', slug: 'a', tags: [], title: 'A' },
        name: 'article_viewed',
        viewId: 'v',
      },
      { ...ctx, ip: '198.51.100.1' },
    )
    expect(viewed.properties).toMatchObject({
      $ip: '198.51.100.1',
      article_author: null,
      article_categories: ['tra|vel'],
      article_categories_key: '|travel|',
      article_tags_key: '',
      view_id: 'v',
    })
    expect(viewed.properties).not.toHaveProperty('$geoip_disable')
    expect(toPosthogItem({ ...common, articleId: '1', maxScrollDepth: 80, name: 'article_engaged', seconds: 12, totalSeconds: 40, viewId: 'v' }, ctx).properties).toMatchObject({
      engaged_seconds: 12,
      max_scroll_depth: 80,
      total_engaged_seconds: 40,
    })
    expect(toPosthogItem({ ...common, articleId: '1', depth: 75, name: 'article_scroll_depth', viewId: 'v' }, ctx).properties).toMatchObject({ scroll_depth: 75 })
    expect(termKey([])).toBe('')
  })
})

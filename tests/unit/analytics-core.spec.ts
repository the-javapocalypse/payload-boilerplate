import { describe, expect, it } from 'vitest'

import { articleMeta } from '@/analytics/article'
import { COLLECT_PATH, parseAnalyticsSettings, trackerConfig } from '@/analytics/config'
import { adminUrlFor, enrichRef, payloadContentDirectory, publicUrlFor } from '@/analytics/content'
import { countryName } from '@/analytics/countries'
import { emptyData, trendingFloor } from '@/analytics/empty'
import { EVENT_SCHEMA_VERSION, LIMITS, sanitizeBatch, sanitizeEvent } from '@/analytics/events'
import {
  buildQuery,
  clampLimit,
  customRange,
  DEFAULT_LIMIT,
  isRangePreset,
  MAX_LIMIT,
  presetRange,
  previousRange,
  rangeDays,
  rangeLabel,
} from '@/analytics/range'
import { classifyTrafficSource, deviceType, isBot, referrerHost, sourceForHost } from '@/analytics/traffic'
import { AnalyticsProviderError, WIDGET_METHODS, type WidgetKind } from '@/analytics/types'

const NOW = Date.parse('2026-12-10T15:30:00Z')
const base = { path: '/posts/a', sessionId: 'sess1', ts: '2026-12-10T15:29:00.000Z', v: 1 }

describe('event schema validation', () => {
  it('accepts a page view and keeps only known fields, trimmed and capped', () => {
    const event = sanitizeEvent(
      {
        ...base,
        evil: 'x',
        name: 'page_viewed',
        pageType: 'article',
        path: '/posts/a?x=1#y',
        previousPath: '/journal',
        referrer: 'https://www.google.com/search?q=secret',
        title: `  Hello\u0000   world ${'x'.repeat(400)}`,
        utm: { campaign: 'Spring', foo: 'bar', medium: 'Email', source: '' },
      },
      NOW,
    )
    expect(event).toMatchObject({
      name: 'page_viewed',
      pageType: 'article',
      path: '/posts/a',
      previousPath: '/journal',
      referrer: 'https://www.google.com/search?q=secret',
      utm: { campaign: 'spring', medium: 'email' },
      v: EVENT_SCHEMA_VERSION,
    })
    expect(event && 'evil' in event).toBe(false)
    expect((event as { title: string }).title.startsWith('Hello world')).toBe(true)
    expect((event as { title: string }).title.length).toBe(LIMITS.title)
  })

  it('drops non-http referrers, bad paths and unknown page types', () => {
    const event = sanitizeEvent({ ...base, name: 'page_viewed', pageType: 'bogus', previousPath: '//evil', referrer: 'javascript:alert(1)', utm: 'x' }, NOW)
    expect(event).toMatchObject({ pageType: 'other', title: '' })
    expect(event).not.toHaveProperty('referrer')
    expect(event).not.toHaveProperty('previousPath')
    expect(event).not.toHaveProperty('utm')
  })

  it('rejects wrong versions, names, sessions and paths', () => {
    expect(sanitizeEvent(null)).toBeNull()
    expect(sanitizeEvent({ ...base, name: 'page_viewed', v: 2 })).toBeNull()
    expect(sanitizeEvent({ ...base, name: 'clicked' })).toBeNull()
    expect(sanitizeEvent({ ...base, name: 'page_viewed', sessionId: 'a b' })).toBeNull()
    expect(sanitizeEvent({ ...base, name: 'page_viewed', path: 'https://x.test/a' })).toBeNull()
  })

  it('clamps timestamps outside the accepted skew to the server time', () => {
    const event = sanitizeEvent({ ...base, name: 'page_viewed', ts: '2020-01-01T00:00:00Z' }, NOW)
    expect(event?.ts).toBe(new Date(NOW).toISOString())
    expect(sanitizeEvent({ ...base, name: 'page_viewed', ts: 'nope' }, NOW)?.ts).toBe(new Date(NOW).toISOString())
  })

  it('validates article views with taxonomy', () => {
    const event = sanitizeEvent(
      {
        ...base,
        article: {
          author: 'Ali',
          categories: [{ name: 'Travel', slug: 'travel' }, { slug: 'no-name' }, { name: 'x', slug: 'bad slug' }, 'junk'],
          id: 12,
          publishedAt: '2026-11-01T00:00:00Z',
          readingMinutes: 4.4,
          slug: 'a',
          tags: 'nope',
          title: 'A',
        },
        name: 'article_viewed',
        viewId: 'v1',
      },
      NOW,
    )
    expect(event).toMatchObject({
      article: {
        author: 'Ali',
        categories: [
          { name: 'Travel', slug: 'travel' },
          { name: 'no-name', slug: 'no-name' },
        ],
        id: '12',
        publishedAt: '2026-11-01T00:00:00.000Z',
        readingMinutes: 4,
        tags: [],
      },
    })
    expect(sanitizeEvent({ ...base, article: { id: 1, slug: 'a' }, name: 'article_viewed' })).toBeNull()
    expect(sanitizeEvent({ ...base, article: { id: 'x y', slug: 'a' }, name: 'article_viewed', viewId: 'v' })).toBeNull()
    expect(sanitizeEvent({ ...base, article: null, name: 'article_viewed', viewId: 'v' })).toBeNull()
    const minimal = sanitizeEvent({ ...base, article: { id: 1, publishedAt: 'never', slug: 'a' }, name: 'article_viewed', viewId: 'v' })
    expect(minimal).toMatchObject({ article: { title: 'a' } })
    expect((minimal as { article: object }).article).not.toHaveProperty('publishedAt')
  })

  it('clamps engagement and validates scroll milestones', () => {
    expect(sanitizeEvent({ ...base, articleId: '1', maxScrollDepth: 180, name: 'article_engaged', seconds: 99999, viewId: 'v' })).toMatchObject({
      maxScrollDepth: 100,
      seconds: LIMITS.secondsPerFlush,
      totalSeconds: LIMITS.secondsPerFlush,
    })
    expect(sanitizeEvent({ ...base, articleId: '1', name: 'article_engaged', seconds: 'x', viewId: 'v' })).toBeNull()
    expect(sanitizeEvent({ ...base, articleId: '1', depth: 50, name: 'article_scroll_depth', viewId: 'v' })).toMatchObject({ depth: 50 })
    expect(sanitizeEvent({ ...base, articleId: '1', depth: 60, name: 'article_scroll_depth', viewId: 'v' })).toBeNull()
  })

  it('validates batches', () => {
    expect(sanitizeBatch(null)).toEqual({ ok: false, reason: 'shape' })
    expect(sanitizeBatch({ events: 'x' })).toEqual({ ok: false, reason: 'shape' })
    expect(sanitizeBatch({ events: new Array(LIMITS.eventsPerBatch + 1).fill({}) })).toEqual({ ok: false, reason: 'too_many' })
    const result = sanitizeBatch({ events: [{ ...base, name: 'page_viewed' }, { bad: true }] }, NOW)
    expect(result).toMatchObject({ dropped: 1, ok: true })
  })
})

describe('traffic classification', () => {
  it('reduces referrers to hosts', () => {
    expect(referrerHost('https://www.Google.com/search?q=x')).toBe('google.com')
    expect(referrerHost('ftp://x.test')).toBeNull()
    expect(referrerHost('nope')).toBeNull()
    expect(referrerHost(undefined)).toBeNull()
  })

  it.each([
    [{ referrer: 'https://www.google.co.uk/' }, 'search', 'google.co.uk'],
    [{ referrer: 'https://duckduckgo.com/' }, 'search', 'duckduckgo.com'],
    [{ referrer: 'https://t.co/abc' }, 'social', 't.co'],
    [{ referrer: 'https://old.reddit.com/r/x' }, 'social', 'old.reddit.com'],
    [{ referrer: 'https://mail.google.com/' }, 'email', 'mail.google.com'],
    [{ referrer: 'https://blog.example.org/post' }, 'referral', 'blog.example.org'],
    [{ ownOrigin: 'http://localhost:3000', referrer: 'http://localhost:3000/journal' }, 'direct', null],
    [{}, 'direct', null],
    [{ utm: { medium: 'newsletter' } }, 'email', null],
    [{ utm: { medium: 'social' } }, 'social', null],
    [{ utm: { medium: 'cpc' } }, 'search', null],
    [{ utm: { medium: 'banner' } }, 'campaign', null],
    [{ utm: { source: 'newsletter' } }, 'email', null],
    [{ utm: { source: 'linkedin' } }, 'social', null],
    [{ utm: { source: 'bing' } }, 'search', null],
    [{ utm: { source: 'partner' } }, 'campaign', null],
  ])('%j → %s', (input, source, host) => {
    expect(classifyTrafficSource(input)).toEqual({ host, source })
  })

  it('classifies bare hosts and devices, and spots bots', () => {
    expect(sourceForHost('news.ycombinator.com')).toBe('social')
    expect(sourceForHost('yandex.ru')).toBe('search')
    expect(deviceType('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).toBe('mobile')
    expect(deviceType('Mozilla/5.0 (iPad; CPU OS 17_0)')).toBe('tablet')
    expect(deviceType('Mozilla/5.0 (Linux; Android 14; SM-X)')).toBe('tablet')
    expect(deviceType('Mozilla/5.0 (Linux; Android 14; Pixel) Mobile')).toBe('mobile')
    expect(deviceType('Mozilla/5.0 (Macintosh)')).toBe('desktop')
    expect(isBot('Googlebot/2.1')).toBe(true)
    expect(isBot('Mozilla/5.0 HeadlessChrome/120')).toBe(true)
    expect(isBot('')).toBe(true)
    expect(isBot('Mozilla/5.0 (Macintosh) Chrome/120 Safari/537.36')).toBe(false)
  })
})

describe('ranges and queries', () => {
  it('builds whole-day preset ranges ending today and the previous period', () => {
    const range = presetRange('7d', NOW)
    expect(range).toEqual({ days: 7, from: '2026-12-04T00:00:00.000Z', preset: '7d', to: '2026-12-11T00:00:00.000Z' })
    expect(previousRange(range)).toEqual({ days: 7, from: '2026-11-27T00:00:00.000Z', preset: '7d', to: range.from })
    expect(rangeDays(range)).toHaveLength(7)
    expect(rangeDays(range)[0]).toBe('2026-12-04')
    expect(rangeLabel(range)).toBe('Last 7 days')
  })

  it('builds custom ranges, clamped to today and a year', () => {
    const range = customRange('2026-12-01', '2027-03-01', NOW)!
    expect(range).toMatchObject({ days: 10, preset: 'custom', to: '2026-12-11T00:00:00.000Z' })
    expect(rangeLabel(range)).toBe('Dec 1, 2026 – Dec 10, 2026')
    expect(customRange('2020-01-01', '2026-12-10', NOW)?.days).toBe(366)
    expect(customRange('x', '2026-12-10', NOW)).toBeNull()
    expect(customRange('2026-12-10', '2026-12-01', NOW)).toBeNull()
  })

  it('sanitises loose input', () => {
    expect(isRangePreset('90d')).toBe(true)
    expect(isRangePreset('1y')).toBe(false)
    expect(clampLimit('7')).toBe(7)
    expect(clampLimit(999)).toBe(MAX_LIMIT)
    expect(clampLimit(0)).toBe(1)
    expect(clampLimit('x')).toBe(DEFAULT_LIMIT)
    expect(buildQuery({ category: 'travel', limit: 3, postId: 12, range: '7d' }, NOW)).toMatchObject({ category: 'travel', limit: 3, postId: '12', range: { days: 7 } })
    expect(buildQuery({ category: "x' OR 1=1", postId: '1;drop', range: 'bogus' }, NOW)).toEqual({ limit: DEFAULT_LIMIT, range: presetRange('30d', NOW) })
    expect(buildQuery({ from: '2026-12-01', range: 'custom', to: '2026-12-05' }, NOW).range).toMatchObject({ days: 5, preset: 'custom' })
    expect(buildQuery({ from: 'x', range: 'custom', to: 'y' }, NOW).range.preset).toBe('30d')
  })
})

describe('settings', () => {
  it('defaults to none and no collection', () => {
    expect(parseAnalyticsSettings({})).toEqual({ collect: false, consent: 'cookieless', providers: [], respectDnt: true })
    expect(parseAnalyticsSettings({ ANALYTICS_PROVIDER: 'none' }).providers).toEqual([])
    expect(trackerConfig(parseAnalyticsSettings({}))).toBeNull()
  })

  it('parses providers, consent and DNT', () => {
    const settings = parseAnalyticsSettings({ ANALYTICS_CONSENT: 'Consent', ANALYTICS_PROVIDER: ' PostHog , demo,posthog', ANALYTICS_RESPECT_DNT: 'false' })
    expect(settings).toEqual({ collect: true, consent: 'consent', providers: ['posthog', 'demo'], respectDnt: false })
    expect(trackerConfig(settings)).toEqual({ consent: 'consent', endpoint: COLLECT_PATH, respectDnt: false })
    expect(parseAnalyticsSettings({ ANALYTICS_COLLECT: 'off', ANALYTICS_CONSENT: 'weird', ANALYTICS_PROVIDER: 'demo' })).toMatchObject({ collect: false, consent: 'cookieless' })
  })

  it('reads process.env by default', () => {
    expect(parseAnalyticsSettings().providers).toEqual([])
    expect(trackerConfig()).toBeNull()
  })
})

describe('content directory', () => {
  const docs = [
    { categories: [{ name: 'Travel', slug: 'travel' }, 3, null], id: 1, publishedAt: '2026-11-01', slug: 'a', tags: [{ slug: 'kyoto', title: 'Kyoto' }, { name: 'x' }], title: 'A' },
    { categories: 'x', id: 2, publishedAt: null, slug: null, tags: undefined, title: '' },
  ]

  it('loads published posts once and maps taxonomy', async () => {
    let calls = 0
    const dir = payloadContentDirectory({
      find: (async (args: { where: unknown }) => {
        calls++
        expect(args.where).toEqual({ _status: { equals: 'published' } })
        return { docs }
      }) as never,
    })
    const list = await dir.listArticles()
    await dir.listArticles()
    expect(calls).toBe(1)
    expect(list).toEqual([
      { categories: [{ name: 'Travel', slug: 'travel' }], id: '1', publishedAt: '2026-11-01', slug: 'a', tags: [{ name: 'Kyoto', slug: 'kyoto' }], title: 'A' },
      { categories: [], id: '2', publishedAt: null, slug: '2', tags: [], title: 'Untitled' },
    ])
  })

  it('returns [] on failure and retries next time', async () => {
    let calls = 0
    const dir = payloadContentDirectory({
      find: (async () => {
        calls++
        if (calls === 1) throw new Error('db')
        return { docs: [] }
      }) as never,
    })
    expect(await dir.listArticles()).toEqual([])
    expect(await dir.listArticles()).toEqual([])
    expect(calls).toBe(2)
  })

  it('enriches refs with current title and URLs, leaving unknown ids alone', () => {
    const byId = new Map([['1', { categories: [], id: '1', publishedAt: null, slug: 'new-slug', tags: [], title: 'Current' }]])
    expect(enrichRef({ id: '1', slug: 'old', title: 'Old' }, byId)).toEqual({
      adminUrl: adminUrlFor('1'),
      id: '1',
      publicUrl: publicUrlFor('new-slug'),
      slug: 'new-slug',
      title: 'Current',
    })
    expect(enrichRef({ id: '9', slug: 'gone', title: 'Gone' }, byId)).toEqual({ id: '9', slug: 'gone', title: 'Gone' })
    expect(publicUrlFor('a b')).toBe('/posts/a%20b')
  })
})

describe('misc', () => {
  it('names countries', () => {
    expect(countryName('gb')).toBe('United Kingdom')
    expect(countryName('ZZ')).toBe('Unknown')
    expect(countryName('123')).toBe('Unknown')
  })

  it('builds valid empty data for every widget', () => {
    const query = buildQuery({ range: '7d' }, NOW)
    for (const kind of Object.keys(WIDGET_METHODS) as WidgetKind[]) expect(emptyData(kind, query)).toBeTruthy()
    expect(emptyData('overview', query).pageViewSeries).toHaveLength(7)
    expect(trendingFloor(90)).toBe(30)
    expect(trendingFloor(7)).toBe(5)
  })

  it('carries error codes on provider errors', () => {
    const error = new AnalyticsProviderError('rate_limited', 'slow down', 30)
    expect(error).toMatchObject({ code: 'rate_limited', message: 'slow down', name: 'AnalyticsProviderError', retryAfter: 30 })
  })

  it('builds article metadata from a rendered post', () => {
    expect(
      articleMeta(
        { categories: [{ name: 'Travel', slug: 'travel' }, 4, { slug: 'x' }], id: 5, publishedAt: '2026-11-01T00:00:00Z', slug: 'a', tags: [{ name: '', slug: 'kyoto' }], title: 'A' },
        { author: 'Ali', readingTime: '4 min' },
      ),
    ).toEqual({
      author: 'Ali',
      categories: [
        { name: 'Travel', slug: 'travel' },
        { name: 'x', slug: 'x' },
      ],
      id: '5',
      publishedAt: '2026-11-01T00:00:00Z',
      readingMinutes: 4,
      slug: 'a',
      tags: [{ name: 'kyoto', slug: 'kyoto' }],
      title: 'A',
    })
    expect(articleMeta({ categories: null, id: 6, slug: null, title: null }, { readingTime: null })).toEqual({ categories: [], id: '6', slug: '6', tags: [], title: 'Untitled' })
  })
})

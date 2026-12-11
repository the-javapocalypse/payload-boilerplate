/**
 * Provider contract: every provider (demo, noop, posthog with a mocked Query API, composite) answers
 * every method with data of the same domain shape, honours limits, and the registry/composition work.
 */
import { describe, expect, it, vi } from 'vitest'

import { buildQuery } from '@/analytics/range'
import { createProvider, PROVIDER_FACTORIES } from '@/analytics/registry'
import { composeProviders } from '@/analytics/providers/composite'
import { createDemoProvider, hash, unit } from '@/analytics/providers/demo'
import { createNoopProvider } from '@/analytics/providers/noop'
import { createPosthogProvider } from '@/analytics/providers/posthog'
import {
  PARTIAL_KEY,
  SCROLL_MILESTONES,
  TRAFFIC_SOURCES,
  WIDGET_METHODS,
  type AnalyticsQuery,
  type AnalyticsQueryProvider,
  type QueryMethod,
} from '@/analytics/types'

import { ARTICLES, directory, POSTHOG_CONFIG, posthogFetch } from '../helpers/analytics'

const NOW = Date.parse('2026-12-10T12:00:00Z')

const query = (extra: Partial<AnalyticsQuery> = {}): AnalyticsQuery => ({ ...buildQuery({ limit: 5, range: '30d' }, NOW), ...extra })

const isRef = (value: unknown) => expect(value).toMatchObject({ id: expect.any(String), slug: expect.any(String), title: expect.any(String) })

/** Shape assertions shared by every provider. */
async function checkContract(provider: AnalyticsQueryProvider, q: AnalyticsQuery) {
  const overview = await provider.getOverview(q)
  expect(overview.pageViewSeries).toHaveLength(q.range.days)
  expect(overview.sessionSeries).toHaveLength(q.range.days)
  for (const totals of [overview.current, overview.previous]) {
    expect(totals).toMatchObject({ articleViews: expect.any(Number), pageViews: expect.any(Number), sessions: expect.any(Number) })
  }

  const top = await provider.getTopContent(q)
  expect(top.items.length).toBeLessThanOrEqual(q.limit)
  for (const item of top.items) {
    isRef(item.content)
    expect(item.share).toBeGreaterThanOrEqual(0)
    expect(item.share).toBeLessThanOrEqual(1)
  }
  expect(top.items.map((i) => i.views)).toEqual([...top.items.map((i) => i.views)].sort((a, b) => b - a))

  const trending = await provider.getTrending(q)
  expect(trending.minViews).toBeGreaterThanOrEqual(5)
  for (const item of trending.items) {
    isRef(item.content)
    expect(item.views).toBeGreaterThan(item.previousViews)
    expect(item.growth === null ? item.previousViews === 0 : item.growth > 0).toBe(true)
  }

  const engagement = await provider.getEngagement(q)
  for (const m of SCROLL_MILESTONES) expect(engagement.milestones[m]).toBeGreaterThanOrEqual(0)

  const journeys = await provider.getJourneys(q)
  for (const step of [...journeys.before, ...journeys.after]) {
    expect(['content', 'entry', 'exit']).toContain(step.node.kind)
    if (step.node.kind === 'content') isRef(step.node.content)
  }
  expect(journeys.after.every((s) => s.node.kind !== 'entry')).toBe(true)

  const related = await provider.getRelatedContent(q)
  for (const pair of related.pairs) {
    isRef(pair.a)
    isRef(pair.b)
    expect(pair.jaccard).toBeLessThanOrEqual(1)
  }

  const sources = await provider.getTrafficSources(q)
  for (const s of sources.sources) expect(TRAFFIC_SOURCES).toContain(s.source)
  const shareSum = sources.sources.reduce((acc, s) => acc + s.share, 0)
  if (sources.sources.length) expect(shareSum).toBeCloseTo(1, 1)

  const categories = await provider.getPopularCategories(q)
  for (const c of categories.items) expect(c.category).toMatchObject({ name: expect.any(String), slug: expect.any(String) })

  const interests = await provider.getUserInterests(q)
  for (const i of [...interests.categories, ...interests.tags]) expect(i.relative).toBeLessThanOrEqual(1)

  const locations = await provider.getTrafficLocations(q)
  for (const c of locations.countries) expect(c.code).toMatch(/^[A-Z]{2}$/)
  return { categories, engagement, interests, journeys, locations, overview, related, sources, top, trending }
}

describe('provider contract', () => {
  const demo = () => createDemoProvider({ content: directory(), now: () => NOW }).query
  const posthog = () => createPosthogProvider({ config: POSTHOG_CONFIG, fetch: posthogFetch() }).query

  it.each([
    ['demo', demo],
    ['noop', () => createNoopProvider().query],
    ['posthog', posthog],
  ])('%s satisfies the domain contract', async (_name, make) => {
    const provider = make()
    expect(typeof provider.id).toBe('string')
    expect(typeof provider.label).toBe('string')
    for (const method of Object.values(WIDGET_METHODS)) expect(typeof provider[method]).toBe('function')
    await checkContract(provider, query())
    await checkContract(provider, query({ category: 'travel', postId: '1' }))
  })
})

describe('demo provider', () => {
  it('is deterministic for a day and built from real content', async () => {
    const a = await checkContract(createDemoProvider({ content: directory(), now: () => NOW }).query, query())
    const b = await checkContract(createDemoProvider({ content: directory(), now: () => NOW + 1000 }).query, query())
    expect(a).toEqual(b)
    expect(a.top.items.length).toBeGreaterThan(0)
    expect(a.top.items.every((i) => ARTICLES.some((x) => x.id === i.content.id))).toBe(true)
    expect(a.categories.items.map((c) => c.category.slug).sort()).toEqual(['food', 'travel'])
    expect(a.locations.countries[0].name).toBeTruthy()
    expect(a.journeys.focus?.id).toBe(a.top.items[0].content.id)
    expect(a.journeys.before.some((s) => s.node.kind === 'entry')).toBe(true)
    expect(a.journeys.after.some((s) => s.node.kind === 'exit')).toBe(true)
    expect(a.sources.referrers.length).toBeGreaterThan(0)
    expect(hash('x')).toBe(hash('x'))
    expect(unit('a', 1)).toBeLessThan(1)
  })

  it('honours category and focus filters', async () => {
    const provider = createDemoProvider({ content: directory(), now: () => NOW }).query
    const top = await provider.getTopContent(query({ category: 'food' }))
    expect(top.items.map((i) => i.content.id).sort()).toEqual(['2', '3'])
    const focused = await provider.getTopContent(query({ postId: '3' }))
    expect(focused.items.map((i) => i.content.id)).toEqual(['3'])
    const journeys = await provider.getJourneys(query({ postId: '4' }))
    expect(journeys.focus?.id).toBe('4')
    const outOfCategory = await provider.getJourneys(query({ category: 'food', postId: '1' }))
    expect(outOfCategory.focus?.id).toBe('1')
    const related = await provider.getRelatedContent(query({ postId: '1' }))
    expect(related.focus?.id).toBe('1')
    expect(related.items.every((i) => i.content.id !== '1')).toBe(true)
    expect(await provider.getRelatedContent(query({ postId: '999' }))).toEqual({ focus: null, items: [], pairs: [] })
    const cats = await provider.getPopularCategories(query({ category: 'food' }))
    expect(cats.items.map((c) => c.category.slug)).toEqual(['food'])
  })

  it('returns empty data without articles', async () => {
    const provider = createDemoProvider({ content: directory([]) }).query
    expect((await provider.getTopContent(query())).items).toEqual([])
    expect(await provider.getJourneys(query())).toEqual({ after: [], before: [], focus: null, focusViews: 0, transitions: [] })
    expect((await provider.getEngagement(query())).avgEngagedSeconds).toBeNull()
    expect((await provider.getOverview(query())).current.pageViews).toBe(0)
    expect((await provider.getTrafficSources(query())).sources).toEqual([])
  })
})

describe('noop provider', () => {
  it('reports not configured with setup steps and never collects', async () => {
    const provider = createNoopProvider('why')
    expect(provider.query.status()).toMatchObject({ configured: false, reason: 'why' })
    expect(provider.query.status().setup?.length).toBeGreaterThan(0)
    expect(provider.collector.enabled).toBe(false)
    await expect(provider.collector.capture([], { ip: null, origin: '', userAgent: '' })).resolves.toBeUndefined()
  })
})

describe('registry and composition', () => {
  const deps = { content: directory(), env: {} }

  it('creates none, demo, posthog and composites', () => {
    expect(createProvider({ collect: false, consent: 'cookieless', providers: [], respectDnt: true }, deps).id).toBe('none')
    expect(createProvider({ collect: true, consent: 'cookieless', providers: ['demo'], respectDnt: true }, deps).id).toBe('demo')
    const posthog = createProvider({ collect: true, consent: 'cookieless', providers: ['posthog'], respectDnt: true }, deps)
    expect(posthog.query.status().configured).toBe(false)
    expect(posthog.collector.enabled).toBe(false)
    const both = createProvider({ collect: true, consent: 'cookieless', providers: ['posthog', 'demo'], respectDnt: true }, deps)
    expect(both.id).toBe('posthog+demo')
    expect(both.collector.enabled).toBe(true)
    const unknown = createProvider({ collect: true, consent: 'cookieless', providers: ['matomo'], respectDnt: true }, deps)
    expect(unknown.query.status().reason).toContain('matomo')
    expect(Object.keys(PROVIDER_FACTORIES)).toEqual(['demo', 'posthog'])
  })

  it('routes methods to overrides and isolates collector failures', async () => {
    const primary = createDemoProvider({ content: directory(), now: () => NOW })
    const custom = createNoopProvider()
    const recommendations: AnalyticsQueryProvider = { ...primary.query, getRelatedContent: vi.fn(async () => ({ focus: null, items: [], pairs: [] })), id: 'engine' }
    const failing = { capture: vi.fn(async () => Promise.reject(new Error('down'))), enabled: true, id: 'bad' }
    const good = { capture: vi.fn(async () => undefined), enabled: true, id: 'good' }
    const errors: string[] = []
    const composite = composeProviders({
      collectors: [failing, good, custom.collector],
      onCollectorError: (id) => errors.push(id),
      overrides: { getRelatedContent: recommendations },
      query: primary.query,
    })
    expect(composite.id).toBe('demo+bad+good+none')
    await composite.query.getRelatedContent(query())
    expect(recommendations.getRelatedContent).toHaveBeenCalled()
    expect((await composite.query.getTopContent(query())).items.length).toBeGreaterThan(0)
    expect(composite.query.status()).toEqual({ configured: true })
    await composite.collector.capture([], { ip: null, origin: '', userAgent: '' })
    expect(good.capture).toHaveBeenCalled()
    expect(errors).toEqual(['bad'])

    const notReady = composeProviders({ collectors: [], id: 'x', overrides: { getTrending: custom.query } as Partial<Record<QueryMethod, AnalyticsQueryProvider>>, query: primary.query })
    expect(notReady.query.status().configured).toBe(false)
    expect(notReady.collector.enabled).toBe(false)
    await composeProviders({ collectors: [failing], query: primary.query }).collector.capture([], { ip: null, origin: '', userAgent: '' })
  })
})

describe('posthog adapter mapping', () => {
  it('maps fixtures to domain results', async () => {
    const fetchMock = posthogFetch()
    const provider = createPosthogProvider({ config: POSTHOG_CONFIG, fetch: fetchMock }).query
    const q = query()
    const overview = await provider.getOverview(q)
    expect(overview.current).toEqual({ articleViews: 200, avgEngagedSeconds: 150, pageViews: 400, sessions: 150 })
    expect(overview.previous.avgEngagedSeconds).toBe(100)
    expect(overview.pageViewSeries.find((p) => p.date === '2026-12-09')?.value).toBe(40)

    const top = await provider.getTopContent(q)
    expect(top).toEqual({
      items: [
        { avgEngagedSeconds: 120, content: { id: '1', slug: 'one', title: 'One' }, sessions: 50, share: 0.3, views: 60 },
        { avgEngagedSeconds: null, content: { id: '2', slug: 'two', title: 'Two' }, sessions: 30, share: 0.2, views: 40 },
      ],
      totalViews: 200,
    })

    const trending = await provider.getTrending(q)
    expect(trending.items[0]).toMatchObject({ growth: null, score: 31 })
    expect(trending.items[1]).toMatchObject({ growth: 2 })

    const engagement = await provider.getEngagement(q)
    expect(engagement).toMatchObject({ avgEngagedSeconds: 150.6, avgScrollDepth: 66.7, engagedViews: 80, medianEngagedSeconds: 120, readThroughRate: 0.5 })
    expect(engagement.items[0]).toMatchObject({ avgEngagedSeconds: 182, avgScrollDepth: 71 })

    const journeys = await provider.getJourneys(q)
    expect(journeys.focus).toEqual({ id: '1', slug: 'one', title: 'One' })
    expect(journeys.focusViews).toBe(16)
    expect(journeys.before[0]).toEqual({ count: 11, node: { kind: 'entry' }, share: 11 / 16 })
    expect(journeys.after.find((s) => s.node.kind === 'exit')?.count).toBe(6)
    expect(journeys.transitions[0]).toMatchObject({ count: 9, from: { id: '1' }, to: { id: '2' } })

    const related = await provider.getRelatedContent(q)
    expect(related.pairs[0]).toMatchObject({ a: { id: '1' }, b: { id: '2' }, coSessions: 6, jaccard: 0.25, lift: 1.5 })
    const focused = await provider.getRelatedContent({ ...q, postId: '1' })
    expect(focused.focus?.title).toBe('One')
    expect(focused.items[0].content.title).toBe('Two')

    const sources = await provider.getTrafficSources(q)
    expect(sources.totalSessions).toBe(100)
    expect(sources.sources[0]).toEqual({ sessions: 55, share: 0.55, source: 'direct' })
    expect(sources.referrers.map((r) => r.host)).toEqual(['google.com', 't.co', 'linkedin.com'])

    const categories = await provider.getPopularCategories(q)
    expect(categories.items[0]).toEqual({ avgEngagedSeconds: 140, category: { name: 'travel', slug: 'travel' }, share: 0.7, views: 70 })
    expect(categories.items[1].avgEngagedSeconds).toBeNull()

    const interests = await provider.getUserInterests(q)
    expect(interests.categories[1]).toMatchObject({ kind: 'category', relative: 0.5, score: 60 })
    expect(interests.tags[0]).toMatchObject({ kind: 'tag', relative: 1 })

    const locations = await provider.getTrafficLocations(q)
    expect(locations.countries[0]).toEqual({ code: 'GB', name: 'United Kingdom', sessions: 40, share: 40 / 65 })
    expect(locations.countries.find((c) => c.code === 'ZZ')?.name).toBe('Unknown')
    expect(locations.cities[0]).toEqual({ city: 'London', countryCode: 'GB', sessions: 30 })

    // Every request: Bearer personal key, HogQLQuery, project path.
    for (const [url, init] of fetchMock.mock.calls) {
      expect(url).toBe('https://eu.posthog.com/api/projects/123/query/')
      expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer phx_test')
      expect(JSON.parse(String(init?.body)).query.kind).toBe('HogQLQuery')
    }
  })

  it('marks results partial when a secondary query fails, and tolerates empty answers', async () => {
    const fail = () => new Response('boom', { status: 500 })
    const provider = createPosthogProvider({
      config: POSTHOG_CONFIG,
      fetch: posthogFetch({
        'site-analytics: article labels': fail,
        'site-analytics: article transitions': fail,
        'site-analytics: engagement by article': fail,
        'site-analytics: interests by tag': fail,
        'site-analytics: overview series': fail,
        'site-analytics: total article views': fail,
      }),
    }).query
    const q = query()
    expect(await provider.getOverview(q)).toMatchObject({ [PARTIAL_KEY]: true })
    const top = await provider.getTopContent(q)
    expect(top).toMatchObject({ [PARTIAL_KEY]: true, totalViews: 100 })
    expect(await provider.getEngagement(q)).toMatchObject({ [PARTIAL_KEY]: true, items: [] })
    expect(await provider.getUserInterests(q)).toMatchObject({ [PARTIAL_KEY]: true, tags: [] })
    const journeys = await provider.getJourneys(q)
    expect(journeys).toMatchObject({ [PARTIAL_KEY]: true, transitions: [] })
    // Without labels, the fallback title is used (the service later fills real titles from the CMS).
    expect(journeys.focus).toEqual({ id: '1', slug: '1', title: 'Article 1' })

    const empty = createPosthogProvider({
      config: POSTHOG_CONFIG,
      fetch: posthogFetch({
        'site-analytics: engagement summary': [[0, 0, null, null, null, 0, 0, 0, 0]],
        'site-analytics: overview totals': [],
        'site-analytics: sessions per article': [],
        'site-analytics: top content': [],
      }),
    }).query
    expect((await empty.getEngagement(q)).avgEngagedSeconds).toBeNull()
    expect((await empty.getOverview(q)).current).toEqual({ articleViews: 0, avgEngagedSeconds: null, pageViews: 0, sessions: 0 })
    expect(await empty.getJourneys(q)).toMatchObject({ after: [], before: [], focus: null })
    expect((await empty.getRelatedContent(q)).pairs[0]).toMatchObject({ lift: 0 })
  })

  it('captures through /batch/ when a project key is set, and reports failures', async () => {
    const fetchMock = posthogFetch()
    const provider = createPosthogProvider({ config: POSTHOG_CONFIG, fetch: fetchMock })
    expect(provider.collector.enabled).toBe(true)
    await provider.collector.capture(
      [{ deviceType: 'desktop', name: 'page_viewed', pageType: 'home', path: '/', receivedAt: 'x', sessionId: 's', title: 'Home', trafficSource: 'direct', ts: '2026-12-10T00:00:00.000Z', v: 1 }],
      { ip: '203.0.113.9', origin: 'https://site.test', userAgent: 'UA' },
    )
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://eu.i.posthog.com/batch/')
    const body = JSON.parse(String(init?.body))
    expect(body.api_key).toBe('phc_test')
    expect(body.batch[0]).toMatchObject({ distinct_id: 's', event: 'page_viewed', properties: { $ip: '203.0.113.9', $process_person_profile: false } })

    const logger = { error: vi.fn() }
    const failing = createPosthogProvider({ config: POSTHOG_CONFIG, fetch: async () => new Response('', { status: 503 }), logger })
    await expect(failing.collector.capture([{ deviceType: 'desktop', name: 'page_viewed', pageType: 'home', path: '/', receivedAt: 'x', sessionId: 's', title: '', ts: 'x', v: 1 }], { ip: null, origin: '', userAgent: '' })).rejects.toThrow('HTTP 503')
    expect(logger.error).toHaveBeenCalled()

    const keyless = createPosthogProvider({ config: { ...POSTHOG_CONFIG, projectKey: '' }, fetch: fetchMock })
    fetchMock.mockClear()
    await keyless.collector.capture([], { ip: null, origin: '', userAgent: '' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reads its config from the environment by default', () => {
    const provider = createPosthogProvider()
    expect(provider.query.status().configured).toBe(false)
    expect(provider.query.status().setup?.join(' ')).toContain('POSTHOG_PROJECT_ID')
  })
})

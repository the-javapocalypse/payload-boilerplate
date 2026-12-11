import '../helpers/nextMocks'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createAnalyticsService, enrichData, noCache, type CacheRunner } from '@/analytics/service'
import { createDemoProvider } from '@/analytics/providers/demo'
import { createNoopProvider } from '@/analytics/providers/noop'
import { buildQuery } from '@/analytics/range'
import { AnalyticsProviderError, PARTIAL_KEY, type AnalyticsQueryProvider } from '@/analytics/types'

import { nextSpies, resetNextMocks } from '../helpers/nextMocks'
import { ARTICLES, directory } from '../helpers/analytics'
import { fakeUser } from '../helpers/users'

beforeEach(resetNextMocks)

const NOW = Date.parse('2026-12-10T12:00:00Z')
const query = buildQuery({ limit: 5, range: '30d' }, NOW)
const admin = fakeUser('administrator')
const editor = fakeUser('editor')

function demo(): AnalyticsQueryProvider {
  return createDemoProvider({ content: directory(), now: () => NOW }).query
}

describe('analytics service', () => {
  it('returns an ok envelope with enriched content for admins and editors', async () => {
    const service = createAnalyticsService({ content: directory(), now: () => NOW, provider: demo() })
    expect(service).toMatchObject({ configured: true, providerId: 'demo', providerLabel: 'Demo data', status: { configured: true } })
    for (const viewer of [admin, editor]) {
      const result = await service.run('topContent', query, viewer)
      expect(result).toMatchObject({ generatedAt: new Date(NOW).toISOString(), provider: 'demo', range: query.range, status: 'ok' })
      expect(result.data?.items[0].content.adminUrl).toMatch(/^\/admin\/collections\/posts\/\d$/)
      expect(result.data?.items[0].content.publicUrl).toMatch(/^\/posts\//)
    }
  })

  it('refuses everyone else without calling the provider', async () => {
    const provider = { ...demo(), getTopContent: vi.fn() }
    const service = createAnalyticsService({ provider })
    for (const viewer of [fakeUser('author'), fakeUser('contributor'), null, undefined]) {
      expect(await service.run('topContent', query, viewer)).toMatchObject({ data: null, status: 'forbidden' })
    }
    expect(provider.getTopContent).not.toHaveBeenCalled()
  })

  it('reports not configured with setup steps', async () => {
    const service = createAnalyticsService({ provider: createNoopProvider().query })
    const result = await service.run('overview', query, admin)
    expect(result.status).toBe('not_configured')
    expect(result.setup?.length).toBeGreaterThan(0)
    expect(service.configured).toBe(false)
    const silent = createAnalyticsService({ provider: { ...createNoopProvider().query, status: () => ({ configured: false }) } })
    expect((await silent.run('overview', query, admin)).error).toBeUndefined()
  })

  it('isolates provider failures into error envelopes and logs them', async () => {
    const logger = { error: vi.fn() }
    const provider: AnalyticsQueryProvider = {
      ...demo(),
      getTrending: async () => Promise.reject(new AnalyticsProviderError('rate_limited', 'slow', 60)),
      getTrafficLocations: async () => Promise.reject(new Error('secret internals')),
    }
    const service = createAnalyticsService({ logger, provider })
    expect(await service.run('trending', query, admin)).toMatchObject({ error: { code: 'rate_limited', message: 'slow', retryAfter: 60 }, status: 'error' })
    const unknown = await service.run('locations', query, admin)
    expect(unknown).toMatchObject({ error: { code: 'unknown' }, status: 'error' })
    expect(unknown.error?.message).not.toContain('secret')
    expect((await service.run('topContent', query, admin)).status).toBe('ok')
    expect(logger.error).toHaveBeenCalledTimes(2)
  })

  it('moves the partial marker to the envelope', async () => {
    const provider: AnalyticsQueryProvider = { ...demo(), getTopContent: async () => ({ [PARTIAL_KEY]: true, items: [], totalViews: 0 }) as never }
    const result = await createAnalyticsService({ provider }).run('topContent', query, admin)
    expect(result.partial).toBe(true)
    expect(result.data).toEqual({ items: [], totalViews: 0 })
  })

  it('uses the cache runner with stable keys and tags, and keeps generatedAt from the cached value', async () => {
    const calls: { key: string[]; tags: string[] }[] = []
    const store = new Map<string, unknown>()
    const cache: CacheRunner = async (key, tags, fn) => {
      calls.push({ key, tags })
      const id = key.join('|')
      if (!store.has(id)) store.set(id, await fn())
      return store.get(id) as never
    }
    const getOverview = vi.fn(demo().getOverview)
    let now = NOW
    const service = createAnalyticsService({ cache, now: () => now, provider: { ...demo(), getOverview } })
    const first = await service.run('overview', query, admin)
    now += 60_000
    const second = await service.run('overview', query, admin)
    expect(getOverview).toHaveBeenCalledTimes(1)
    expect(second.generatedAt).toBe(first.generatedAt)
    expect(calls[0]).toEqual({ key: ['demo', 'overview', JSON.stringify(query)], tags: ['analytics', 'analytics:overview'] })
    expect(await noCache(['x'], [], async () => 1)).toBe(1)
  })

  it('keeps provider labels when the content lookup fails', async () => {
    const service = createAnalyticsService({ content: { listArticles: async () => Promise.reject(new Error('db')) }, provider: demo() })
    // demo reads the same failing directory? No: the provider has its own; only enrichment fails here.
    const result = await service.run('topContent', query, admin)
    expect(result.status).toBe('ok')
    expect(result.data?.items[0].content.adminUrl).toBeUndefined()
  })

  it('enriches nested refs and term names', () => {
    const data = { a: [{ content: { id: '1', slug: 'x', title: 'Old' } }], term: { name: 'travel', slug: 'travel' }, other: { name: 'n', slug: 's', extra: 1 } }
    expect(enrichData(data, ARTICLES)).toEqual({
      a: [{ content: { adminUrl: '/admin/collections/posts/1', id: '1', publicUrl: '/posts/one', slug: 'one', title: 'One' } }],
      other: { extra: 1, name: 'n', slug: 's' },
      term: { name: 'Travel', slug: 'travel' },
    })
    expect(enrichData({ t: { name: 'zz', slug: 'zz' } }, ARTICLES)).toEqual({ t: { name: 'zz', slug: 'zz' } })
  })
})

describe('server wiring', () => {
  it('caches through unstable_cache and lets provider errors through', async () => {
    const { nextCacheRunner, ANALYTICS_TTL_SECONDS } = await import('@/analytics/server')
    expect(ANALYTICS_TTL_SECONDS).toBe(300)
    expect(await nextCacheRunner(['k'], ['analytics'], async () => 7)).toBe(7)
    await expect(nextCacheRunner(['k'], [], async () => Promise.reject(new Error('provider')))).rejects.toThrow('provider')
  })

  it('builds the service and collector from env and revalidates the analytics tag', async () => {
    const { getAnalyticsService, getCollector, refreshAnalyticsCache } = await import('@/analytics/server')
    const service = getAnalyticsService()
    expect(service.providerId).toBe('none')
    expect((await service.run('overview', query, admin)).status).toBe('not_configured')
    const collector = getCollector()
    expect(collector).toBe(getCollector())
    expect(collector.enabled).toBe(false)
    refreshAnalyticsCache()
    expect(nextSpies.revalidateTag).toHaveBeenCalledWith('analytics', { expire: 0 })
    nextSpies.revalidateTag.mockImplementationOnce(() => {
      throw new Error('outside request')
    })
    expect(() => refreshAnalyticsCache()).not.toThrow()
  })

  it('demo service reads posts through Payload lazily', async () => {
    vi.resetModules()
    vi.stubEnv('ANALYTICS_PROVIDER', 'demo')
    const find = vi.fn(async () => ({ docs: [{ categories: [], id: 1, publishedAt: null, slug: 'p', tags: [], title: 'P' }] }))
    vi.doMock('payload', async (orig) => ({ ...(await orig<typeof import('payload')>()), getPayload: async () => ({ find }) }))
    try {
      const { getAnalyticsService } = await import('@/analytics/server')
      const result = await getAnalyticsService().run('topContent', query, admin)
      expect(result.status).toBe('ok')
      expect(result.data?.items[0].content).toMatchObject({ id: '1', publicUrl: '/posts/p' })
      expect(find).toHaveBeenCalledTimes(1)
    } finally {
      vi.doUnmock('payload')
      vi.unstubAllEnvs()
      vi.resetModules()
    }
  })
  it('runs uncached when there is no incremental cache, with the right key and TTL', async () => {
    vi.resetModules()
    const calls: unknown[][] = []
    vi.doMock('next/cache', () => ({
      revalidateTag: vi.fn(),
      unstable_cache: (...args: unknown[]) => {
        calls.push(args)
        return () => Promise.reject(new Error('no incremental cache'))
      },
    }))
    try {
      const { nextCacheRunner } = await import('@/analytics/server')
      expect(await nextCacheRunner(['k'], ['analytics'], async () => 8)).toBe(8)
      expect(calls[0].slice(1)).toEqual([['analytics', 'k'], { revalidate: 300, tags: ['analytics'] }])
    } finally {
      vi.doUnmock('next/cache')
      vi.resetModules()
    }
  })
})

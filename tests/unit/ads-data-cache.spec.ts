import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ cacheCalls: [] as unknown[][] }))

vi.mock('next/cache', () => ({
  unstable_cache: (fn: unknown, keys: unknown, options: unknown) => {
    state.cacheCalls.push([keys, options])
    return fn
  },
}))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }) }))
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), cache: <T,>(fn: T) => fn }))
vi.mock('@/payload.config', () => ({ default: {} }))

const find = vi.hoisted(() => vi.fn())
vi.mock('payload', () => ({
  getPayload: async () => ({
    find,
    findGlobal: async () => ({ enabled: true, gptPath: '' }),
  }),
}))

import { ADS_REVALIDATE_SECONDS, loadAds, SCHEDULE_LEAD_MS } from '@/ads/data'

const NOW = Date.parse('2026-12-10T12:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
  find.mockReset()
  find.mockImplementation(async () => ({ docs: [] }))
})
afterEach(() => vi.useRealTimers())

describe('loadAds schedule window and cache', () => {
  it('caches the read for 5 minutes under the ads tag', () => {
    expect(ADS_REVALIDATE_SECONDS).toBe(300)
    expect(state.cacheCalls).toHaveLength(1)
    expect(state.cacheCalls[0][1]).toMatchObject({ revalidate: 300, tags: ['ads'] })
  })

  it('asks for creatives that are enabled, not ended and start within 10 minutes (or have no start)', async () => {
    expect(SCHEDULE_LEAD_MS).toBe(10 * 60 * 1000)
    await loadAds()
    const query = find.mock.calls.map((call) => call[0]).find((arg) => arg.collection === 'ad-creatives')
    const horizon = new Date(NOW + 10 * 60_000).toISOString()
    expect(query.where.and).toContainEqual({
      or: [{ startAt: { exists: false } }, { startAt: { equals: null } }, { startAt: { less_than_equal: horizon } }],
    })
    expect(query.where.and).toContainEqual({ enabled: { not_equals: false } })
  })

  it('also filters what the database returned (a creative past the horizon never reaches the data)', async () => {
    const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString()
    find.mockImplementation(async (arg: { collection: string }) =>
      arg.collection === 'ad-creatives'
        ? {
            docs: [
              { id: 'none', startAt: null },
              { id: 'edge', startAt: at(10) },
              { id: 'over', startAt: at(10.1) },
              { endAt: at(-1), id: 'ended' },
              { id: 'live', startAt: at(-60) },
            ],
          }
        : { docs: [] },
    )
    const data = await loadAds()
    expect(Object.keys(data!.creatives).sort()).toEqual(['edge', 'live', 'none'])
  })
})

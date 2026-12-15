import '../helpers/nextMocks'

import { describe, expect, it, vi } from 'vitest'

const find = vi.hoisted(() => vi.fn(async () => ({ docs: [{ id: 'a1' }, { id: 7 }] })))
vi.mock('payload', () => ({ getPayload: async () => ({ find }) }))
vi.mock('@payload-config', () => ({ default: {} }))

import { getKnownCreativeIds } from '@/analytics/server'

describe('getKnownCreativeIds', () => {
  it('reads every ad-creatives id from the CMS (any state, ids only) as a set of strings', async () => {
    const ids = await getKnownCreativeIds()
    expect([...ids].sort()).toEqual(['7', 'a1'])
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ collection: 'ad-creatives', depth: 0, pagination: false, select: {} }))
    expect((find.mock.calls[0] as unknown[])[0]).not.toHaveProperty('where')
  })
})

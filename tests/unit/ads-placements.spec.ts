import { describe, expect, it } from 'vitest'

import { placementsFor } from '@/ads/placements'
import type { ResolvedPlacement } from '@/ads/types'

const slotType = (name: string) => ({ id: name, name }) as never

function placement(over: Partial<ResolvedPlacement> & { slotIndex: string }): ResolvedPlacement {
  return {
    createdAt: '',
    enabled: true,
    id: over.slotIndex,
    order: 0,
    pageTypes: ['post'],
    region: 'top',
    slotType: slotType('banner970x250'),
    title: over.slotIndex,
    updatedAt: '',
    ...over,
  } as ResolvedPlacement
}

const ids = (list: ResolvedPlacement[]) => list.map((entry) => entry.slotIndex)

describe('placementsFor', () => {
  it('keeps only placements for the page type and groups them by region', () => {
    const result = placementsFor({
      pageType: 'post',
      placements: [
        placement({ pageTypes: ['post', 'home'], region: 'top', slotIndex: 'a' }),
        placement({ pageTypes: ['home'], region: 'top', slotIndex: 'b' }),
        placement({ pageTypes: ['post'], region: 'sidebar', slotIndex: 'c' }),
        placement({ pageTypes: ['post'], region: 'after-content', slotIndex: 'd' }),
        placement({ pageTypes: ['post'], region: 'sticky-footer', slotIndex: 'e' }),
        placement({ pageTypes: ['post'], region: 'interstitial', slotIndex: 'f' }),
        placement({ pageTypes: ['post'], region: 'skin', slotIndex: 'g' }),
      ],
    })
    expect(ids(result.top)).toEqual(['a'])
    expect(ids(result.sidebar)).toEqual(['c'])
    expect(ids(result.afterContent)).toEqual(['d'])
    expect(ids(result.stickyFooter)).toEqual(['e'])
    expect(ids(result.interstitial)).toEqual(['f'])
    expect(ids(result.skin)).toEqual(['g'])
  })

  it('skips disabled placements, placements without page types and unpopulated slot types', () => {
    const result = placementsFor({
      pageType: 'post',
      placements: [
        placement({ enabled: false, slotIndex: 'off' }),
        placement({ pageTypes: [], slotIndex: 'none' }),
        placement({ pageTypes: null, slotIndex: 'null' }),
        placement({ slotIndex: 'raw', slotType: 'abc' as never }),
        placement({ slotIndex: 'ok' }),
      ],
    })
    expect(ids(result.top)).toEqual(['ok'])
  })

  it('sorts by order, keeping insertion order for ties', () => {
    const result = placementsFor({
      pageType: 'post',
      placements: [
        placement({ order: 5, slotIndex: 'late' }),
        placement({ order: 1, slotIndex: 'first' }),
        placement({ order: 1, slotIndex: 'second' }),
        placement({ order: null, slotIndex: 'zero' }),
      ],
    })
    expect(ids(result.top)).toEqual(['zero', 'first', 'second', 'late'])
  })

  it('include: needs one of the categories on posts and category archives', () => {
    const rule = [placement({ categoriesInclude: ['c1', { id: 'c2' } as never], pageTypes: ['post', 'category', 'tag'], slotIndex: 'only' })]
    expect(ids(placementsFor({ categoryIds: ['c2'], pageType: 'post', placements: rule }).top)).toEqual(['only'])
    expect(placementsFor({ categoryIds: ['c9'], pageType: 'post', placements: rule }).top).toEqual([])
    expect(placementsFor({ categoryIds: [], pageType: 'category', placements: rule }).top).toEqual([])
    expect(ids(placementsFor({ categoryIds: ['c1'], pageType: 'category', placements: rule }).top)).toEqual(['only'])
  })

  it('exclude: drops the placement when any category matches', () => {
    const rule = [placement({ categoriesExclude: ['c1'], pageTypes: ['post'], slotIndex: 'never' })]
    expect(placementsFor({ categoryIds: ['c1', 'c2'], pageType: 'post', placements: rule }).top).toEqual([])
    expect(ids(placementsFor({ categoryIds: ['c2'], pageType: 'post', placements: rule }).top)).toEqual(['never'])
  })

  it('category rules do not apply on other page types', () => {
    const rule = [placement({ categoriesExclude: ['c1'], categoriesInclude: ['c9'], pageTypes: ['search', 'tag'], slotIndex: 'x' })]
    expect(ids(placementsFor({ categoryIds: ['c1'], pageType: 'search', placements: rule }).top)).toEqual(['x'])
    expect(ids(placementsFor({ pageType: 'tag', placements: rule }).top)).toEqual(['x'])
  })
})

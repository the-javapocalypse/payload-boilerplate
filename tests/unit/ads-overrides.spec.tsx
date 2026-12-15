import '../helpers/nextMocks'

import { describe, expect, it } from 'vitest'

import { applyPlacementOverrides, placementsFor } from '@/ads/placements'
import { withAdsBody, type PageAds } from '@/ads/resolve'
import type { AdOverrides, AdsData, ResolvedPlacement } from '@/ads/types'
import { slotTypeSeeds } from '@/seedAds'

import { lexical, paragraph, text } from '../helpers/base'

const slotTypes = slotTypeSeeds.map((seed, i) => ({ id: `t${i}`, createdAt: '', updatedAt: '', ...seed })) as never[]
const typeByName = (name: string) => (slotTypes as unknown as Array<{ id: string; name: string }>).find((type) => type.name === name)!

const creative = (id: string, typeName: string, over: Record<string, unknown> = {}) =>
  ({
    clickUrl: 'https://advertiser.example/x',
    enabled: true,
    id,
    media: { alt: 'a', height: 250, id: 'm', mimeType: 'image/png', url: '/m/a.png', width: 300 },
    name: `Creative ${id}`,
    slotTypes: [typeByName(typeName).id],
    ...over,
  }) as never

function placement(slotIndex: string, region: ResolvedPlacement['region'], typeName: string, over: Partial<ResolvedPlacement> = {}): ResolvedPlacement {
  return {
    createdAt: '',
    enabled: true,
    id: slotIndex,
    order: 0,
    pageTypes: ['post'],
    region,
    slotIndex,
    slotType: typeByName(typeName),
    source: 'google',
    title: slotIndex,
    updatedAt: '',
    ...over,
  } as unknown as ResolvedPlacement
}

const placements = [
  placement('1', 'top', 'banner970x250'),
  placement('6', 'sidebar', 'banner300x250', { order: 1 }),
  placement('4', 'sidebar', 'banner300x600', { order: 2 }),
  placement('3', 'interstitial', 'banner750x450'),
]
const data = {
  creatives: {
    big: creative('big', 'banner970x250'),
    half: creative('half', 'banner300x600'),
    mpu: creative('mpu', 'banner300x250'),
  },
} as unknown as AdsData

const grouped = () => placementsFor({ pageType: 'post', placements })
const apply = (overrides: AdOverrides | null | undefined) => applyPlacementOverrides(grouped(), overrides, data)
const ids = (list: ResolvedPlacement[]) => list.map((entry) => entry.slotIndex)

describe('applyPlacementOverrides', () => {
  it('leaves everything alone with no overrides, mode default and "Site default" positions', () => {
    for (const overrides of [undefined, null, {}, { mode: 'default' }, { sidebar: { mode: 'default' }, top: null }] as AdOverrides[]) {
      const result = apply(overrides)
      expect(ids(result.sidebar)).toEqual(['6', '4'])
      expect(ids(result.top)).toEqual(['1'])
      expect(result.sidebar.every((entry) => entry.source === 'google')).toBe(true)
    }
  })

  it('"off" drops that region only', () => {
    const result = apply({ sidebar: { mode: 'off' } })
    expect(result.sidebar).toEqual([])
    expect(ids(result.top)).toEqual(['1'])
    expect(ids(result.interstitial)).toEqual(['3'])
  })

  it('"custom" shows only the chosen ads that fit each placement and drops placements with none', () => {
    const result = apply({ sidebar: { creatives: ['mpu'], mode: 'custom' } })
    expect(ids(result.sidebar)).toEqual(['6'])
    expect(result.sidebar[0]).toMatchObject({ creatives: ['mpu'], source: 'custom' })
  })

  it('"custom" with a creative for each size keeps both placements, each with its own', () => {
    const result = apply({ sidebar: { creatives: [{ id: 'half' }, 'mpu'], mode: 'custom' } })
    expect(ids(result.sidebar)).toEqual(['6', '4'])
    expect(result.sidebar.map((entry) => entry.creatives)).toEqual([['mpu'], ['half']])
  })

  it('"custom" with no fitting ad (wrong size, not loaded because disabled or ended, empty) removes the whole position', () => {
    expect(apply({ sidebar: { creatives: ['big'], mode: 'custom' } }).sidebar).toEqual([])
    expect(apply({ sidebar: { creatives: ['ended', 'missing'], mode: 'custom' } }).sidebar).toEqual([])
    expect(apply({ sidebar: { creatives: [], mode: 'custom' } }).sidebar).toEqual([])
    expect(apply({ sidebar: { mode: 'custom' } }).sidebar).toEqual([])
  })

  it('"custom" replaces a Google placement and an existing custom one alike, and works for the interstitial', () => {
    const result = apply({ interstitial: { creatives: ['mpu'], mode: 'custom' }, top: { creatives: ['big'], mode: 'custom' } })
    expect(result.top[0]).toMatchObject({ creatives: ['big'], source: 'custom' })
    expect(result.interstitial).toEqual([])
    const custom = applyPlacementOverrides(
      placementsFor({ pageType: 'post', placements: [placement('1', 'top', 'banner970x250', { creatives: ['other'], source: 'custom' } as never)] }),
      { top: { creatives: ['big'], mode: 'custom' } },
      data,
    )
    expect(custom.top[0].creatives).toEqual(['big'])
  })

  it('does not change the grouped input and never touches the skin', () => {
    const input = placementsFor({ pageType: 'post', placements: [...placements, placement('12', 'skin', 'banner2x2')] })
    const before = JSON.stringify(input)
    const result = applyPlacementOverrides(input, { sidebar: { mode: 'off' } }, data)
    expect(JSON.stringify(input)).toBe(before)
    expect(ids(result.skin)).toEqual(['12'])
  })
})

describe('withAdsBody with overrides', () => {
  const adsData = (over: Partial<AdsData> = {}): AdsData =>
    ({
      creatives: { a: creative('a', 'inread1'), mine: creative('mine', 'inread1') },
      googleEnabled: true,
      placements: [],
      settings: { inread: { countBlockTypes: ['paragraph'], creatives: ['a'], enabled: true, positions: '1, 3', source: 'google' } },
      slotTypes,
      ...over,
    }) as unknown as AdsData
  const pageAds = (isDraft = false): PageAds =>
    ({ config: {} as never, data: adsData(), isDraft, pageType: 'post', path: '/', regions: {} as never, targeting: {} as never }) as PageAds
  const body = (adOverrides: AdOverrides | undefined, extra: unknown[] = []) => ({
    adOverrides,
    layout: [{ blockType: 'text', content: lexical(...Array.from({ length: 10 }, (_, i) => paragraph(text(`p${i}`)))), id: 't' }, ...extra],
  })
  const adSlots = (result: unknown) =>
    (result as { layout: Array<{ blockType: string; creatives?: unknown; id?: string; source?: string }> }).layout.filter((block) => block.blockType === 'adSlot')

  it('injects as before without an in-article override or with "Site default"', () => {
    expect(adSlots(withAdsBody(body(undefined) as never, pageAds(), { inread: true }))).toHaveLength(2)
    expect(adSlots(withAdsBody(body({ inread: { mode: 'default' } }) as never, pageAds(), { inread: true }))).toHaveLength(2)
  })

  it('in-article "off" injects nothing but keeps editor-placed Ad slot blocks', () => {
    const doc = body({ inread: { mode: 'off' } }, [{ blockType: 'adSlot', id: 'blk', slotIndex: 'x', source: 'custom' }])
    expect(adSlots(withAdsBody(doc as never, pageAds(), { inread: true })).map((block) => block.id)).toEqual(['blk'])
  })

  it('in-article "custom" injects custom slots with the chosen ads, even when the site setting is Google', () => {
    const slots = adSlots(withAdsBody(body({ inread: { creatives: ['mine'], mode: 'custom' } }) as never, pageAds(), { inread: true }))
    expect(slots).toHaveLength(2)
    expect(slots.every((block) => block.source === 'custom' && JSON.stringify(block.creatives) === '["mine"]')).toBe(true)
  })

  it('in-article "custom" works without a GPT path', () => {
    const noGoogle = { ...pageAds(), data: adsData({ googleEnabled: false }) }
    const slots = adSlots(withAdsBody(body({ inread: { creatives: ['mine'], mode: 'custom' } }) as never, noGoogle, { inread: true }))
    expect(slots).toHaveLength(2)
  })

  it('ignores the in-article override where in-article ads do not apply (pages)', () => {
    expect(adSlots(withAdsBody(body({ inread: { mode: 'off' } }) as never, pageAds()))).toHaveLength(0)
  })

  it('"No ads" (null page ads) drops Ad slot blocks in public mode and keeps them in draft mode', () => {
    const blocks = [{ blockType: 'adSlot', id: 'g' }, { blockType: 'adSlot', id: 'c', source: 'custom' }]
    const doc = body({ mode: 'off' }, blocks)
    expect(adSlots(withAdsBody(doc as never, null, { inread: true }))).toHaveLength(0)
    expect(adSlots(withAdsBody(doc as never, null, { inread: true, isDraft: true })).map((block) => block.id)).toEqual(['g', 'c'])
  })
})

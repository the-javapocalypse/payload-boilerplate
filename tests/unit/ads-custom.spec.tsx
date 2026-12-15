import '../helpers/nextMocks'

import React from 'react'
import { describe, expect, it } from 'vitest'

import { slotSizeCss } from '@/ads/config'
import { CustomAdSlot } from '@/ads/CustomAdSlot'
import { isLive, pickCreative } from '@/ads/custom'
import { AdsScripts } from '@/ads/AdsScripts'
import { isHttpUrl } from '@/ads/validation'
import { buildPool, inreadTypeIds, serializeCreative, sizesFor } from '@/ads/pool'
import { withAdsBody, type PageAds } from '@/ads/resolve'
import type { AdsData, CustomAdCreative } from '@/ads/types'
import { slotTypeSeeds } from '@/seedAds'
import { AdSlotBlock } from '@/themes/base/blocks/AdSlot'

import { lexical, paragraph, text } from '../helpers/base'
import { parseHtml, renderHtml } from '../helpers/render'

const slotTypes = slotTypeSeeds.map((seed, i) => ({ id: `t${i}`, createdAt: '', updatedAt: '', ...seed })) as never[]
const typeByName = (name: string) => (slotTypes as unknown as Array<{ id: string; name: string }>).find((type) => type.name === name)!

const media = (over: Record<string, unknown> = {}) => ({
  alt: 'Alt text',
  height: 250,
  id: 'm1',
  mimeType: 'image/png',
  sizes: {
    large: { height: 250, url: '/m/a-large.png', width: 300 },
    medium: { height: 125, url: '/m/a-medium.png', width: 150 },
    thumbnail: { height: null, url: null, width: null },
  },
  url: '/m/a.png',
  width: 300,
  ...over,
})
const doc = (id: string, over: Record<string, unknown> = {}) =>
  ({
    clickUrl: 'https://advertiser.example/x',
    enabled: true,
    id,
    media: media(),
    name: `Creative ${id}`,
    slotTypes: [typeByName('banner300x250').id],
    ...over,
  }) as never

const item = (id: string, over: Partial<CustomAdCreative> = {}): CustomAdCreative => ({
  alt: 'a',
  clickUrl: 'https://x.example',
  endAt: null,
  id,
  label: 'Advertisement',
  media: { mimeType: 'image/png', url: `/${id}.png` },
  name: id,
  openInNewTab: true,
  startAt: null,
  weight: 1,
  ...over,
})

describe('isLive / pickCreative', () => {
  const now = Date.parse('2026-12-10T12:00:00Z')

  it('applies startAt <= now < endAt with either end optional', () => {
    expect(isLive(item('a'), now)).toBe(true)
    expect(isLive(item('a', { startAt: '2026-12-10T12:00:00Z' }), now)).toBe(true)
    expect(isLive(item('a', { startAt: '2026-12-10T12:00:01Z' }), now)).toBe(false)
    expect(isLive(item('a', { endAt: '2026-12-10T12:00:00Z' }), now)).toBe(false)
    expect(isLive(item('a', { endAt: '2026-12-10T12:00:01Z' }), now)).toBe(true)
  })

  it('returns null when nothing is live and ignores ended and not yet started ads', () => {
    const pool = [item('old', { endAt: '2026-01-01T00:00:00Z' }), item('future', { startAt: '2027-01-01T00:00:00Z' })]
    expect(pickCreative(pool, { now, random: () => 0 })).toBeNull()
    expect(pickCreative([], { now, random: () => 0 })).toBeNull()
    expect(pickCreative([...pool, item('now')], { now, random: () => 0.99 })?.id).toBe('now')
  })

  it('picks by weight using the random value', () => {
    const pool = [item('a', { weight: 1 }), item('b', { weight: 3 })]
    const pick = (value: number) => pickCreative(pool, { now, random: () => value })?.id
    expect(pick(0)).toBe('a')
    expect(pick(0.24)).toBe('a')
    expect(pick(0.25)).toBe('b')
    expect(pick(0.999)).toBe('b')
  })

  it('prefers creatives not in avoid, but falls back to them when the pool is exhausted', () => {
    const pool = [item('a'), item('b')]
    expect(pickCreative(pool, { avoid: new Set(['a']), now, random: () => 0 })?.id).toBe('b')
    expect(pickCreative(pool, { avoid: new Set(['a', 'b']), now, random: () => 0 })?.id).toBe('a')
  })
})

describe('isHttpUrl (shared by the save validator and the render step)', () => {
  it('requires http:// or https:// with a host', () => {
    for (const ok of ['http://a.example', 'https://a.example/x?y=1#z', ' https://a.example ', 'HTTPS://A.EXAMPLE', 'https://localhost:3000']) expect(isHttpUrl(ok)).toBe(true)
    for (const bad of ['https:evil.com', 'https:/evil.com', 'https:///evil.com', 'https://', 'https:\\\\evil.com', 'javascript:alert(1)', 'ftp://a.example', '//a.example', 'a.example', '', '  ', null, undefined, 3]) {
      expect(isHttpUrl(bad)).toBe(false)
    }
  })
})

describe('pool serialization', () => {
  it('serializes images with a srcset and defaults', () => {
    const creative = serializeCreative(doc('c1', { altText: '  ', label: '', weight: 500 }))!
    expect(creative).toMatchObject({
      alt: 'Alt text',
      clickUrl: 'https://advertiser.example/x',
      endAt: null,
      id: 'c1',
      label: 'Advertisement',
      openInNewTab: true,
      startAt: null,
      weight: 100,
    })
    expect(creative.media).toMatchObject({ mimeType: 'image/png', url: '/m/a.png' })
    expect(creative.media.srcset).toContain('/m/a-medium.png 150w')
    expect(creative.poster).toBeUndefined()
  })

  it('uses altText over the media alt, the original file for video, and a poster image', () => {
    const creative = serializeCreative(
      doc('v', {
        altText: 'Own alt',
        media: media({ mimeType: 'video/mp4', url: '/m/v.mp4' }),
        mobileMedia: media({ id: 'm3', mimeType: 'video/webm', url: '/m/v-small.webm' }),
        openInNewTab: false,
        poster: media({ id: 'm2', sizes: {}, url: '/m/p.png' }),
      }),
    )!
    expect(creative.alt).toBe('Own alt')
    expect(creative.media).toEqual({ height: 250, mimeType: 'video/mp4', url: '/m/v.mp4', width: 300 })
    expect(creative.mobileMedia?.url).toBe('/m/v-small.webm')
    expect(creative.poster?.url).toBe('/m/p.png')
    expect(creative.openInNewTab).toBe(false)
  })

  it('drops creatives without a populated file or with a non http(s) link', () => {
    expect(serializeCreative(doc('c', { media: 'someid' }))).toBeNull()
    expect(serializeCreative(doc('c', { clickUrl: 'javascript:alert(1)' }))).toBeNull()
    for (const clickUrl of ['https:evil.com', 'https:///evil.com', 'http:/evil.com', 'https://', '//evil.com']) {
      expect(serializeCreative(doc('c', { clickUrl }))).toBeNull()
    }
    expect(serializeCreative(doc('c', { clickUrl: '  HTTPS://ok.example/a  ' }))?.clickUrl).toBe('HTTPS://ok.example/a')
  })

  it('buildPool normalises ids and docs, skips unknown, unfit and duplicate creatives', () => {
    const creatives = {
      a: doc('a'),
      b: doc('b', { slotTypes: [{ id: typeByName('banner728x90').id }] }),
      c: doc('c', { slotTypes: [typeByName('banner300x250').id, typeByName('banner728x90').id] }),
    }
    const fit = [typeByName('banner300x250').id]
    const pool = buildPool(['a', { id: 'b' }, doc('c'), 'a', 'missing', null], { creatives }, fit)
    expect(pool.map((entry) => entry.id)).toEqual(['a', 'c'])
    expect(buildPool(undefined, { creatives }, fit)).toEqual([])
  })

  it('inreadTypeIds and sizesFor', () => {
    expect(inreadTypeIds(slotTypes).length).toBeGreaterThanOrEqual(5)
    expect(sizesFor({ desktopSizes: [{ height: 250, width: 300 }], minWidth: 300, mobileMinWidth: 300 } as never)).toBe('(min-width: 992px) 300px, 300px')
    expect(sizesFor({} as never)).toBe('100vw')
  })
})

describe('CustomAdSlot markup', () => {
  const context = { immediate: false, placementKey: 'p1', region: 'sidebar' as const, sizes: '300px' }

  it('renders the Google wrapper classes with .customAd and never .googleAds', () => {
    const doc = parseHtml(
      renderHtml(<CustomAdSlot context={context} index="6" pool={[item('a')]} style="margin:15px auto" type={{ name: 'banner300x250', role: 'standard' }} />),
    )
    const wrapper = doc.querySelector('.code-block.code-block-6.ads-role-standard.ads-source-custom') as HTMLElement
    expect(wrapper.style.margin).toBe('15px auto')
    const ad = wrapper.querySelector('.customAd') as HTMLElement
    expect(ad.dataset.adtype).toBe('banner300x250')
    expect(ad.dataset.index).toBe('6')
    expect(ad.dataset.device).toBe('all')
    expect(ad.dataset.state).toBe('pending')
    expect(doc.querySelector('.googleAds')).toBeNull()
  })

  it('keeps .ps-rl for in-article slots', () => {
    const doc = parseHtml(
      renderHtml(<CustomAdSlot context={{ ...context, region: 'inread' }} device="desktop" index="inread1" pool={[item('a')]} type={{ name: 'inread1', role: 'inread' }} />),
    )
    expect(doc.querySelector('.code-block.ads-source-custom > .ps-rl > .customAd[data-device="desktop"]')).not.toBeNull()
  })

  it('renders nothing for an empty pool, except in draft mode', () => {
    expect(renderHtml(<CustomAdSlot context={context} index="6" pool={[]} type={{ name: 'banner300x250', role: 'standard' }} />)).toBe('')
    expect(renderHtml(<CustomAdSlot context={context} index="6" isDraft pool={[]} type={{ name: 'banner300x250', role: 'standard' }} />)).toContain('customAd')
  })
})

describe('AdSlotBlock custom branch', () => {
  const type = { id: typeByName('banner300x250').id, name: 'banner300x250', role: 'standard' }
  const props = (block: Record<string, unknown>) =>
    ({ block: { blockType: 'adSlot', id: 'blk', slotType: type, ...block }, dropCap: false, index: 0, path: 'layout.0' }) as unknown as React.ComponentProps<typeof AdSlotBlock>
  const adCustom = { context: { immediate: false, placementKey: 'block:blk', region: 'block', sizes: '300px' }, draft: false, pool: [item('a')] }

  it('renders the attached pool as a custom slot', () => {
    const root = parseHtml(renderHtml(<AdSlotBlock {...props({ adCustom, slotIndex: '5', source: 'custom' })} />))
    expect(root.querySelector('.code-block-5.ads-source-custom .customAd#ad-slot-5')).not.toBeNull()
    expect(root.querySelector('.googleAds')).toBeNull()
  })

  it('renders nothing for a custom block without a pool or with an empty one', () => {
    expect(renderHtml(<AdSlotBlock {...props({ source: 'custom' })} />)).toBe('')
    expect(renderHtml(<AdSlotBlock {...props({ adCustom: { ...adCustom, pool: [] }, source: 'custom' })} />)).toBe('')
  })

  it('keeps the Google markup for source google or unset', () => {
    expect(renderHtml(<AdSlotBlock {...props({ source: 'google' })} />)).toContain('googleAds')
    expect(renderHtml(<AdSlotBlock {...props({})} />)).toContain('googleAds')
  })
})

describe('Google positions without a GPT path', () => {
  const adsData = (over: Partial<AdsData> = {}): AdsData =>
    ({
      creatives: { a: doc('a', { slotTypes: [typeByName('inread1').id] }) },
      googleEnabled: false,
      placements: [],
      settings: { inread: { countBlockTypes: ['paragraph'], enabled: true, positions: '1, 3', source: 'google' } },
      slotTypes,
      ...over,
    }) as unknown as AdsData
  const pageAds = (data: AdsData): PageAds =>
    ({ config: {} as never, data, isDraft: false, pageType: 'post', path: '/', regions: {} as never, targeting: {} as never }) as PageAds
  const body = (n: number, extra: unknown[] = []) => ({
    layout: [{ blockType: 'text', content: lexical(...Array.from({ length: n }, (_, i) => paragraph(text(`p${i}`)))), id: 't' }, ...extra],
  })
  const adSlots = (result: unknown) => (result as { layout: Array<{ blockType: string; creatives?: unknown; source?: string }> }).layout.filter((block) => block.blockType === 'adSlot')

  it('does not inject Google in-article slots and drops Google ad slot blocks, keeping custom ones', () => {
    const doc = body(10, [{ blockType: 'adSlot', id: 'g' }, { blockType: 'adSlot', id: 'c', source: 'custom' }])
    const result = withAdsBody(doc as never, pageAds(adsData()), { inread: true })
    expect(adSlots(result).map((block) => (block as { id?: string }).id)).toEqual(['c'])
  })

  it('injects custom in-article slots carrying the in-article source and pool', () => {
    const data = adsData({
      settings: { inread: { countBlockTypes: ['paragraph'], creatives: ['a'], enabled: true, positions: '1, 3', source: 'custom' } } as never,
    })
    const slots = adSlots(withAdsBody(body(10) as never, pageAds(data), { inread: true }))
    expect(slots).toHaveLength(2)
    expect(slots.every((block) => block.source === 'custom' && JSON.stringify(block.creatives) === '["a"]')).toBe(true)
  })

  it('attaches the serialized pool and placement context to custom blocks, in draft mode too', () => {
    const type = typeByName('banner300x250')
    const data = adsData({ creatives: { a: doc('a') }, googleEnabled: true })
    const blocks = { layout: [{ blockType: 'adSlot', creatives: ['a'], id: 'blk', slotIndex: 'x', slotType: type, source: 'custom' }] }
    for (const isDraft of [false, true]) {
      const [block] = (withAdsBody(blocks as never, { ...pageAds(data), isDraft }) as unknown as { layout: Array<{ adCustom: { context: unknown; draft: boolean; pool: Array<{ id: string }> } }> }).layout
      expect(block.adCustom.pool.map((entry) => entry.id)).toEqual(['a'])
      expect(block.adCustom.draft).toBe(isDraft)
      expect(block.adCustom.context).toMatchObject({ placementKey: 'block:blk', region: 'block' })
    }
  })

  it('in-article slots get the inread placement key and group', () => {
    const data = adsData({
      settings: { inread: { countBlockTypes: ['paragraph'], creatives: ['a'], enabled: true, positions: '1, 3', source: 'custom' } } as never,
    })
    const slots = adSlots(withAdsBody(body(10) as never, pageAds(data), { inread: true })) as unknown as Array<{ adCustom: { context: Record<string, unknown>; pool: unknown[] } }>
    expect(slots.map((block) => block.adCustom.context.placementKey)).toEqual(['inread:1', 'inread:2'])
    expect(slots[0].adCustom.context).toMatchObject({ group: 'inread', region: 'inread' })
    expect(slots[0].adCustom.pool).toHaveLength(1)
  })

  it('injects Google in-article slots as before when a GPT path is set', () => {
    const slots = adSlots(withAdsBody(body(10) as never, pageAds(adsData({ googleEnabled: true })), { inread: true }))
    expect(slots).toHaveLength(2)
    expect(slots.every((block) => block.source === undefined)).toBe(true)
  })

  it('AdsScripts outputs the CSS only, no bootstrap and no gpt.js', () => {
    const html = renderHtml(<AdsScripts ads={adsData()} isDraft={false} />)
    expect(html).toContain('id="ads-slot-sizes"')
    expect(html).not.toContain('ads-bootstrap')
    expect(html).not.toContain('googletag')
  })
})

describe('slotSizeCss for custom ads', () => {
  it('reserves the same box for a pending custom ad', () => {
    const css = slotSizeCss(slotTypes)
    expect(css).toContain('.customAd[data-adtype="banner970x250"][data-state="pending"],.googleAds[data-adtype="banner970x250"].gpt-slot-rendered{min-width:970px;min-height:250px}')
  })
})

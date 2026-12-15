import '../helpers/nextMocks'

import React from 'react'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdsScripts } from '@/ads/AdsScripts'
import { loadAds } from '@/ads/data'
import { buildPool } from '@/ads/pool'
import PostPage from '@/app/(frontend)/posts/[slug]/page'
import type { AdCreative, AdSlotType } from '@/payload-types'
import { CACHE_TAGS } from '@/utilities/cacheTags'

import { lexical, paragraph, text } from '../helpers/base'
import { nextSpies, resetNextMocks, setDraftMode } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'
import { parseHtml, renderPage, renderServer } from '../helpers/render'

vi.mock('@/ads/client/AdPage', () => ({
  AdPage: ({ pageType }: { pageType: string }) => React.createElement('i', { 'data-ad-page': pageType }),
}))
vi.mock('@/analytics/client/TrackArticle', () => ({ TrackArticle: () => null }))
vi.mock('@/analytics/client/AnalyticsRoot', () => ({ AnalyticsRoot: () => null }))

const seed = setupSeed()

type Settings = { enabled: boolean; gptPath: string; inread?: Record<string, unknown>; interstitial?: Record<string, unknown> }

let original: { enabled?: boolean | null; gptPath?: string | null; inread?: unknown; interstitial?: unknown }
let types: Record<string, AdSlotType>
const created: Array<{ collection: 'ad-creatives' | 'ad-placements'; id: string }> = []
let creatives: {
  drift: AdCreative
  ended: AdCreative
  later: AdCreative
  live: AdCreative
  off: AdCreative
  other: AdCreative
  scheduled: AdCreative
  soon: AdCreative
}

async function setAds(data: Settings) {
  const payload = await getTestPayload()
  await payload.updateGlobal({ slug: 'ad-settings', data: data as never })
}

async function makeCreative(extra: Record<string, unknown>, slotTypeName = 'banner300x250') {
  const payload = await getTestPayload()
  const media = await seed.media()
  const doc = await payload.create({
    collection: 'ad-creatives',
    data: {
      clickUrl: 'https://advertiser.example/landing',
      media: media.id,
      name: seed.unique('render-creative'),
      slotTypes: [types[slotTypeName].id],
      ...extra,
    } as never,
  })
  created.push({ collection: 'ad-creatives', id: doc.id })
  return doc
}

async function makePlacement(extra: Record<string, unknown>) {
  const payload = await getTestPayload()
  const doc = await payload.create({
    collection: 'ad-placements',
    data: {
      pageTypes: ['post'],
      region: 'sidebar',
      slotIndex: seed.unique('cust'),
      slotType: types.banner300x250.id,
      title: seed.unique('Custom placement'),
      ...extra,
    } as never,
  })
  created.push({ collection: 'ad-placements', id: doc.id })
  return doc
}

const longBody = (n: number) => lexical(...Array.from({ length: n }, (_, i) => paragraph(text(`Paragraph number ${i + 1}`))))
const renderPost = (slug: string) => renderPage(PostPage, { params: { slug }, searchParams: {} })
const postWithBody = () => seed.post({ layout: [{ blockType: 'text', content: longBody(20) }] })

beforeAll(async () => {
  const payload = await getTestPayload()
  const current = await payload.findGlobal({ slug: 'ad-settings' })
  original = { enabled: current.enabled, gptPath: current.gptPath, inread: current.inread, interstitial: current.interstitial }
  const all = (await payload.find({ collection: 'ad-slot-types', limit: 0, pagination: false })).docs
  types = Object.fromEntries(all.map((type) => [type.name, type]))
  creatives = {
    drift: await makeCreative({ name: 'Drifted' }),
    ended: await makeCreative({ endAt: '2020-01-01T00:00:00.000Z', name: 'Ended' }),
    live: await makeCreative({ name: 'Live' }),
    off: await makeCreative({ enabled: false, name: 'Switched off' }),
    other: await makeCreative({ name: 'Wrong format' }, 'banner728x90'),
    scheduled: await makeCreative({ name: 'Scheduled', startAt: '2099-01-01T00:00:00.000Z' }),
    // inside and outside the 10 minute lead (SCHEDULE_LEAD_MS)
    later: await makeCreative({ name: 'Later', startAt: new Date(Date.now() + 30 * 60_000).toISOString() }),
    soon: await makeCreative({ name: 'Soon', startAt: new Date(Date.now() + 5 * 60_000).toISOString() }),
  }
})

afterAll(async () => {
  const payload = await getTestPayload()
  await payload.updateGlobal({
    slug: 'ad-settings',
    data: {
      enabled: Boolean(original.enabled),
      gptPath: original.gptPath ?? '',
      inread: { ...(original.inread as object), creatives: [], source: 'google' },
      interstitial: { ...(original.interstitial as object), creatives: [], source: 'google' },
    } as never,
  })
  for (const { collection, id } of created.reverse()) await payload.delete({ collection, id, trash: false } as never).catch(() => undefined)
})

beforeEach(() => resetNextMocks())

describe('loadAds with custom ads', () => {
  it('is on without a GPT path (googleEnabled false) and off when disabled', async () => {
    await setAds({ enabled: true, gptPath: '' })
    const data = await loadAds()
    expect(data).not.toBeNull()
    expect(data?.googleEnabled).toBe(false)
    await setAds({ enabled: true, gptPath: '123/site' })
    expect((await loadAds())?.googleEnabled).toBe(true)
    await setAds({ enabled: false, gptPath: '123/site' })
    expect(await loadAds()).toBeNull()
  })

  it('loads enabled, not-ended creatives that start within 10 minutes, with populated media, keyed by id', async () => {
    await setAds({ enabled: true, gptPath: '' })
    const data = await loadAds()
    const ids = Object.keys(data!.creatives)
    expect(ids).toContain(creatives.live.id)
    expect(ids).toContain(creatives.soon.id)
    // A campaign that starts later must not be in the public HTML yet.
    expect(ids).not.toContain(creatives.scheduled.id)
    expect(ids).not.toContain(creatives.later.id)
    expect(ids).toContain(creatives.other.id)
    expect(ids).not.toContain(creatives.ended.id)
    expect(ids).not.toContain(creatives.off.id)
    expect(typeof data!.creatives[creatives.live.id].media).toBe('object')
  })

  it('never renders a creative that starts later, in any pool', async () => {
    await setAds({ enabled: true, gptPath: '' })
    const placement = await makePlacement({ creatives: [creatives.scheduled.id, creatives.later.id, creatives.soon.id], source: 'custom' })
    const data = (await loadAds())!
    expect(buildPool(placement.creatives, data, [types.banner300x250.id]).map((entry) => entry.id)).toEqual([creatives.soon.id])
    // the position still renders (the pool has the one creative that is about to start)
    const post = await postWithBody()
    expect(await renderPost(post.slug)).toContain(`ad-slot-${placement.slotIndex}`)
  })

  it('clears the ads cache tag when a custom ad changes', async () => {
    const payload = await getTestPayload()
    nextSpies.revalidateTag.mockClear()
    await payload.update({ collection: 'ad-creatives', id: creatives.live.id, data: { weight: 2 } })
    expect(nextSpies.revalidateTag).toHaveBeenCalledWith(CACHE_TAGS.ads, { expire: 0 })
  })
})

describe('custom placements', () => {
  it('renders the pool as .customAd inside the Google-like wrapper, never .googleAds', async () => {
    await setAds({ enabled: true, gptPath: '' })
    const placement = await makePlacement({
      creatives: [creatives.live.id, creatives.drift.id, creatives.off.id, creatives.ended.id],
      source: 'custom',
    })
    // Fit is only validated on save: a creative whose formats changed afterwards is dropped at render time.
    const payload = await getTestPayload()
    await payload.update({ collection: 'ad-creatives', id: creatives.drift.id, data: { slotTypes: [types.banner728x90.id] } })
    const post = await postWithBody()
    const html = await renderPost(post.slug)
    const doc = parseHtml(html)
    expect(doc.querySelector('.googleAds')).toBeNull()
    const ad = doc.querySelector(`.code-block.ads-source-custom .customAd#ad-slot-${placement.slotIndex}`)
    expect(ad).not.toBeNull()
    expect(ad!.closest('aside.ad-rail')).not.toBeNull()
    // the pool is what is enabled, not ended and still fits; the schedule is decided in the browser
    const data = (await loadAds())!
    expect(buildPool(placement.creatives, data, [types.banner300x250.id]).map((entry) => entry.id)).toEqual([creatives.live.id])
    expect(html).toContain('customAd')
  })

  it('draft mode still renders the custom position', async () => {
    await setAds({ enabled: true, gptPath: '' })
    const post = await postWithBody()
    setDraftMode(true)
    const doc = parseHtml(await renderPost(post.slug))
    expect(doc.querySelector('.customAd')).not.toBeNull()
    expect(doc.querySelector('[data-ad-page]')).toBeNull()
  })

  it('a custom placement whose pool is empty renders nothing', async () => {
    await setAds({ enabled: true, gptPath: '' })
    const empty = await makePlacement({ creatives: [creatives.off.id], source: 'custom' })
    const post = await postWithBody()
    expect(await renderPost(post.slug)).not.toContain(`ad-slot-${empty.slotIndex}`)
  })
})

describe('ads on without a GPT path', () => {
  beforeAll(() => setAds({ enabled: true, gptPath: '' }))

  it('suppresses Google placements, in-article slots and the AdPage', async () => {
    const post = await postWithBody()
    const html = await renderPost(post.slug)
    expect(html).not.toContain('googleAds')
    expect(html).not.toContain('ps-rl')
    expect(html).not.toContain('data-ad-page')
  })

  it('outputs no gpt.js and no bootstrap, only the slot CSS', async () => {
    const data = await loadAds()
    const html = await renderServer(AdsScripts, { ads: data, isDraft: false })
    expect(html).toContain('ads-slot-sizes')
    expect(html).not.toContain('ads-bootstrap')
    expect(html).not.toContain('googletag')
    const element = AdsScripts({ ads: data, isDraft: false }) as React.ReactElement<{ children: React.ReactNode }>
    const scripts: string[] = []
    const walk = (node: React.ReactNode): void => {
      if (Array.isArray(node)) return node.forEach(walk)
      if (!React.isValidElement(node)) return
      const props = node.props as { children?: React.ReactNode; src?: string }
      if (props.src) scripts.push(props.src)
      walk(props.children)
    }
    walk(element)
    expect(scripts).toEqual([])
  })

  it('custom in-article ads fill the in-article slots, and Google in-article stays off without a path', async () => {
    const fit = await makeCreative({ name: 'Inread fit' }, 'inread1')
    await setAds({ enabled: true, gptPath: '', inread: { creatives: [fit.id], source: 'custom' } })
    const post = await postWithBody()
    const doc = parseHtml(await renderPost(post.slug))
    expect(doc.querySelectorAll('.ps-rl > .customAd').length).toBe(5)
    expect(doc.querySelector('.googleAds')).toBeNull()
    expect(doc.querySelector('#ad-slot-inread1')?.classList.contains('customAd')).toBe(true)
    await setAds({ enabled: true, gptPath: '', inread: { creatives: [fit.id], source: 'google' } })
    expect(parseHtml(await renderPost(post.slug)).querySelector('.ps-rl')).toBeNull()
  })

  it('an Ad slot block with the custom source renders, a Google block is dropped', async () => {
    await setAds({ enabled: true, gptPath: '' })
    const post = await seed.post({
      layout: [
        { blockType: 'text', content: longBody(4) },
        { blockType: 'adSlot', creatives: [creatives.live.id], slotIndex: 'blk-custom', slotType: types.banner300x250.id, source: 'custom' },
        { blockType: 'adSlot', slotIndex: 'blk-google', slotType: types.banner300x250.id },
      ],
    })
    const doc = parseHtml(await renderPost(post.slug))
    expect(doc.querySelector('#ad-slot-blk-custom.customAd')).not.toBeNull()
    expect(doc.querySelector('#ad-slot-blk-google')).toBeNull()
  })
})

describe('custom interstitial', () => {
  it('the interstitial setting turns the Google interstitial placement into a custom overlay', async () => {
    const fit = await makeCreative({ name: 'Interstitial fit' }, 'banner750x450')
    await setAds({ enabled: true, gptPath: '', interstitial: { creatives: [fit.id], source: 'custom' } })
    const payload = await getTestPayload()
    const [placement] = (await payload.find({ collection: 'ad-placements', where: { region: { equals: 'interstitial' } } })).docs
    const wasEnabled = placement.enabled
    await payload.update({ collection: 'ad-placements', id: placement.id, data: { enabled: true, pageTypes: ['post'] } })
    try {
      const post = await postWithBody()
      const doc = parseHtml(await renderPost(post.slug))
      expect(doc.querySelector('.ads-role-interstitial.ads-source-custom .customAd')).not.toBeNull()
      expect(doc.querySelector('.googleAds')).toBeNull()
    } finally {
      await payload.update({ collection: 'ad-placements', id: placement.id, data: { enabled: wasEnabled, pageTypes: placement.pageTypes } })
    }
  })
})

describe('custom ads are not public', () => {
  it('denies anonymous reads of every creative, including the disabled and scheduled ones', async () => {
    const payload = await getTestPayload()
    await expect(
      payload.find({ collection: 'ad-creatives', limit: 0, overrideAccess: false, pagination: false }),
    ).rejects.toThrow()
    await expect(
      payload.findByID({ collection: 'ad-creatives', id: creatives.off.id, overrideAccess: false }),
    ).rejects.toThrow()
    await expect(
      payload.findByID({ collection: 'ad-creatives', id: creatives.scheduled.id, overrideAccess: false }),
    ).rejects.toThrow()
  })

  it('lets administrators and editors read them, but not authors', async () => {
    const payload = await getTestPayload()
    for (const role of ['administrator', 'editor'] as const) {
      const user = await seed.loginAs(role)
      const doc = await payload.findByID({ collection: 'ad-creatives', id: creatives.off.id, overrideAccess: false, user })
      expect(doc.id).toBe(creatives.off.id)
    }
    const author = await seed.loginAs('author')
    await expect(
      payload.findByID({ collection: 'ad-creatives', id: creatives.off.id, overrideAccess: false, user: author }),
    ).rejects.toThrow()
  })

  it('leaves only ids in a populated placement and global for anonymous readers', async () => {
    const payload = await getTestPayload()
    const placement = await makePlacement({ creatives: [creatives.off.id], source: 'custom' })
    const read = await payload.findByID({ collection: 'ad-placements', depth: 2, id: placement.id, overrideAccess: false })
    expect(read.creatives).toEqual([creatives.off.id])
    const found = await payload.find({
      collection: 'ad-placements',
      depth: 2,
      overrideAccess: false,
      where: { id: { equals: placement.id } },
    })
    expect(JSON.stringify(found.docs[0].creatives)).not.toContain('clickUrl')
    const inread = await makeCreative({ enabled: false, name: 'Off in-article' }, 'inread1')
    await payload.updateGlobal({ slug: 'ad-settings', data: { inread: { source: 'custom', creatives: [inread.id] } } as never })
    const settings = await payload.findGlobal({ slug: 'ad-settings', depth: 2, overrideAccess: false })
    expect(JSON.stringify(settings)).not.toContain('clickUrl')
  })

  it('still renders custom ads on the site (the loader reads with override access)', async () => {
    await setAds({ enabled: true, gptPath: '' })
    const data = await loadAds()
    expect(Object.keys(data!.creatives)).toContain(creatives.live.id)
    const placement = await makePlacement({ creatives: [creatives.live.id], source: 'custom' })
    const post = await postWithBody()
    const html = await renderPost(post.slug)
    expect(html).toContain(`ad-slot-${placement.slotIndex}`)
    expect(html).toContain('customAd')
  })
})

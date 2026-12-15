import '../helpers/nextMocks'

import React from 'react'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import CatchAllPage from '@/app/(frontend)/[...slug]/page'
import PostPage from '@/app/(frontend)/posts/[slug]/page'
import type { AdCreative, AdSlotType } from '@/payload-types'

import { lexical, paragraph, text } from '../helpers/base'
import { resetNextMocks, setDraftMode } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'
import { parseHtml, renderPage } from '../helpers/render'

vi.mock('@/ads/client/AdPage', () => ({
  AdPage: ({ pageType }: { pageType: string }) => React.createElement('i', { 'data-ad-page': pageType }),
}))
vi.mock('@/analytics/client/TrackArticle', () => ({ TrackArticle: () => null }))
vi.mock('@/analytics/client/AnalyticsRoot', () => ({ AnalyticsRoot: () => null }))

const seed = setupSeed()

let original: { enabled?: boolean | null; gptPath?: string | null; inread?: unknown; interstitial?: unknown }
let types: Record<string, AdSlotType>
const created: string[] = []
let ads: { billboard: AdCreative; inread: AdCreative; interstitial: AdCreative; mpu: AdCreative }

async function makeCreative(name: string, slotTypeName: string) {
  const payload = await getTestPayload()
  const media = await seed.media()
  const doc = await payload.create({
    collection: 'ad-creatives',
    data: {
      clickUrl: 'https://advertiser.example/landing',
      media: media.id,
      name: seed.unique(name),
      slotTypes: [types[slotTypeName].id],
    } as never,
  })
  created.push(doc.id)
  return doc
}

const longBody = (n: number) => lexical(...Array.from({ length: n }, (_, i) => paragraph(text(`Paragraph number ${i + 1}`))))
const renderPost = (slug: string) => renderPage(PostPage, { params: { slug }, searchParams: {} })
const renderPageDoc = (slug: string) => renderPage(CatchAllPage, { params: { slug: [slug] }, searchParams: {} })
const post = (adOverrides?: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  seed.post({ adOverrides, layout: [{ blockType: 'text', content: longBody(20) }], ...extra })

beforeAll(async () => {
  const payload = await getTestPayload()
  const current = await payload.findGlobal({ slug: 'ad-settings' })
  original = { enabled: current.enabled, gptPath: current.gptPath, inread: current.inread, interstitial: current.interstitial }
  const all = (await payload.find({ collection: 'ad-slot-types', limit: 0, pagination: false })).docs
  types = Object.fromEntries(all.map((type) => [type.name, type]))
  ads = {
    billboard: await makeCreative('ov-billboard', 'banner970x250'),
    inread: await makeCreative('ov-inread', 'inread1'),
    interstitial: await makeCreative('ov-interstitial', 'banner750x450'),
    mpu: await makeCreative('ov-mpu', 'banner300x250'),
  }
  await payload.updateGlobal({ slug: 'ad-settings', data: { enabled: true, gptPath: '123/site' } as never })
})

afterAll(async () => {
  const payload = await getTestPayload()
  await payload.updateGlobal({
    slug: 'ad-settings',
    data: { enabled: Boolean(original.enabled), gptPath: original.gptPath ?? '' } as never,
  })
  for (const id of created.reverse()) await payload.delete({ collection: 'ad-creatives', id, trash: false } as never).catch(() => undefined)
})

beforeEach(() => resetNextMocks())

describe('adOverrides schema', () => {
  it('adds an Ads tab after Content and SEO on posts and pages', async () => {
    const payload = await getTestPayload()
    for (const slug of ['posts', 'pages'] as const) {
      const first = payload.config.collections.find((collection) => collection.slug === slug)!.fields[0] as { tabs?: Array<{ label?: unknown }>; type: string }
      expect(first.type).toBe('tabs')
      expect(first.tabs?.map((tab) => tab.label)).toEqual([expect.any(String), 'SEO', 'Ads'])
    }
  })

  it('defaults to "Site default" everywhere', async () => {
    const doc = await seed.post()
    expect(doc.adOverrides?.mode).toBe('default')
    for (const position of ['top', 'sidebar', 'afterContent', 'stickyFooter', 'interstitial', 'inread'] as const) {
      expect(doc.adOverrides?.[position]?.mode).toBe('default')
    }
    const page = await seed.page()
    expect(page.adOverrides?.mode).toBe('default')
    expect(page.adOverrides?.top?.mode).toBe('default')
  })

  it('has no in-article position on pages', async () => {
    const payload = await getTestPayload()
    const page = await seed.page()
    const updated = await payload.update({
      collection: 'pages',
      id: page.id,
      data: { adOverrides: { inread: { mode: 'off' } } } as never,
    })
    expect((updated.adOverrides as Record<string, unknown>).inread).toBeUndefined()
  })

  it('lets an editor change it and an author only read it, without blocking the author from saving other fields', async () => {
    const payload = await getTestPayload()
    const editor = await seed.loginAs('editor')
    const author = await seed.loginAs('author')
    const own = await seed.post({ author: author.id })
    const edited = await payload.update({
      collection: 'posts',
      id: own.id,
      data: { adOverrides: { top: { mode: 'off' } } } as never,
      overrideAccess: false,
      user: editor,
    })
    expect(edited.adOverrides?.top?.mode).toBe('off')

    const saved = await payload.update({
      collection: 'posts',
      id: own.id,
      data: { adOverrides: { mode: 'off', sidebar: { mode: 'off' } }, title: 'Author edit' } as never,
      overrideAccess: false,
      user: author,
    })
    expect(saved.title).toBe('Author edit')
    expect(saved.adOverrides?.mode).toBe('default')
    expect(saved.adOverrides?.sidebar?.mode).toBe('default')
    expect(saved.adOverrides?.top?.mode).toBe('off')

    // an author creating a post cannot set it either
    const created = await payload.create({
      collection: 'posts',
      data: { adOverrides: { mode: 'off' }, slug: seed.unique('author-new'), title: 'New', _status: 'draft' } as never,
      draft: true,
      overrideAccess: false,
      user: author,
    })
    seed.track('posts', created.id)
    expect(created.adOverrides?.mode).toBe('default')
  })

  it('lets an author save a post whose stored overrides are custom', async () => {
    const payload = await getTestPayload()
    const author = await seed.loginAs('author')
    const own = await post({ sidebar: { creatives: [ads.mpu.id], mode: 'custom' } }, { author: author.id })
    const saved = await payload.update({
      collection: 'posts',
      id: own.id,
      data: { title: 'Still saves' },
      depth: 0,
      overrideAccess: false,
      user: author,
    })
    expect(saved.adOverrides?.sidebar).toMatchObject({ creatives: [ads.mpu.id], mode: 'custom' })
  })

  it('requires at least one ad for "Custom ads" and checks the ad format of each position', async () => {
    const payload = await getTestPayload()
    const target = await seed.post()
    const update = (adOverrides: Record<string, unknown>) =>
      payload.update({ collection: 'posts', id: target.id, data: { adOverrides } as never, depth: 0 })

    await expect(update({ sidebar: { creatives: [], mode: 'custom' } })).rejects.toThrow()
    await expect(update({ sidebar: { mode: 'custom' } })).rejects.toThrow()
    await expect(update({ sidebar: { creatives: [ads.billboard.id], mode: 'custom' } })).rejects.toThrow()
    await expect(update({ top: { creatives: [ads.mpu.id], mode: 'custom' } })).rejects.toThrow()
    await expect(update({ inread: { creatives: [ads.mpu.id], mode: 'custom' } })).rejects.toThrow()
    await expect(update({ interstitial: { creatives: [ads.mpu.id], mode: 'custom' } })).rejects.toThrow()
    await expect(update({ sidebar: { creatives: ['000000000000000000000000'], mode: 'custom' } })).rejects.toThrow()

    // only checked while the position is "Custom ads"
    await expect(update({ sidebar: { creatives: [ads.billboard.id], mode: 'off' } })).resolves.toBeTruthy()
    await expect(update({ sidebar: { creatives: [ads.mpu.id], mode: 'custom' } })).resolves.toBeTruthy()
    await expect(update({ top: { creatives: [ads.billboard.id], mode: 'custom' } })).resolves.toBeTruthy()
    await expect(update({ inread: { creatives: [ads.inread.id], mode: 'custom' } })).resolves.toBeTruthy()
    await expect(update({ interstitial: { creatives: [ads.interstitial.id], mode: 'custom' } })).resolves.toBeTruthy()
  })

  it('offers only fitting ads in the picker', async () => {
    const payload = await getTestPayload()
    type Flat = { filterOptions?: (args: unknown) => Promise<unknown>; flattenedFields?: Flat[]; name?: string }
    const posts = payload.collections.posts.config.flattenedFields as unknown as Flat[]
    const group = posts.find((field) => field.name === 'adOverrides')!
    const picker = (position: string) =>
      group.flattenedFields!.find((field) => field.name === position)!.flattenedFields!.find((field) => field.name === 'creatives')!
    const options = (await picker('sidebar').filterOptions!({ req: { payload }, siblingData: {} })) as { slotTypes: { in: string[] } }
    expect([...options.slotTypes.in].sort()).toEqual([types.banner300x250.id, types.banner300x600.id].sort())
    const inread = (await picker('inread').filterOptions!({ req: { payload }, siblingData: {} })) as { slotTypes: { in: string[] } }
    expect(inread.slotTypes.in).toContain(types.inread1.id)
    expect(inread.slotTypes.in).not.toContain(types.banner300x250.id)
  })

  it('returns only ids of the chosen ads to anonymous readers', async () => {
    const payload = await getTestPayload()
    const doc = await post({ sidebar: { creatives: [ads.mpu.id], mode: 'custom' } })
    const read = await payload.findByID({ collection: 'posts', depth: 2, id: doc.id, overrideAccess: false })
    expect(read.adOverrides?.sidebar?.mode).toBe('custom')
    expect(read.adOverrides?.sidebar?.creatives).toEqual([ads.mpu.id])
  })
})

describe('stale ad choices never block a save', () => {
  it('after the chosen ad stops fitting, authors and editors can still save; a new non-fitting choice is rejected', async () => {
    const payload = await getTestPayload()
    const editor = await seed.loginAs('editor')
    const author = await seed.loginAs('author')
    const stale = await makeCreative('ov-stale', 'banner300x250')
    const own = await post({ sidebar: { creatives: [stale.id], mode: 'custom' } }, { author: author.id })
    await payload.update({ collection: 'ad-creatives', id: stale.id, data: { slotTypes: [types.banner728x90.id] } })

    const saveAs = (user: typeof author, data: Record<string, unknown>) =>
      payload.update({ collection: 'posts', id: own.id, data: data as never, depth: 0, overrideAccess: false, user })
    expect((await saveAs(author, { title: 'Author still saves' })).title).toBe('Author still saves')
    expect((await saveAs(editor, { title: 'Editor still saves' })).title).toBe('Editor still saves')
    // the admin form sends the whole group back unchanged
    const stored = await payload.findByID({ collection: 'posts', depth: 0, id: own.id })
    await expect(saveAs(editor, { adOverrides: stored.adOverrides, title: 'Resent group' })).resolves.toBeTruthy()
    // changing the choice to something that does not fit is still rejected
    await expect(saveAs(editor, { adOverrides: { sidebar: { creatives: [ads.billboard.id], mode: 'custom' } } })).rejects.toThrow()
    await expect(saveAs(editor, { adOverrides: { sidebar: { creatives: [stale.id, ads.mpu.id], mode: 'custom' } } })).rejects.toThrow()
    // switching another position to Custom with an unfitting ad is a change too
    await expect(saveAs(editor, { adOverrides: { top: { creatives: [stale.id], mode: 'custom' } } })).rejects.toThrow()
    // a still-empty custom choice is rejected
    await expect(saveAs(editor, { adOverrides: { sidebar: { creatives: [], mode: 'custom' } } })).rejects.toThrow()
    // and it keeps rendering nothing for the stale ad
    const dom = parseHtml(await renderPost(own.slug))
    expect(dom.querySelector('aside.ad-rail .customAd')).toBeNull()
  })

  it('after the position loses its placements, saves still work', async () => {
    const payload = await getTestPayload()
    const editor = await seed.loginAs('editor')
    const author = await seed.loginAs('author')
    const own = await post({ sidebar: { creatives: [ads.mpu.id], mode: 'custom' } }, { author: author.id })
    const sidebar = (await payload.find({ collection: 'ad-placements', depth: 0, limit: 0, where: { region: { equals: 'sidebar' } } })).docs
    try {
      for (const placement of sidebar) await payload.update({ collection: 'ad-placements', id: placement.id, data: { enabled: false } })
      const save = (user: typeof author, title: string) =>
        payload.update({ collection: 'posts', id: own.id, data: { title }, depth: 0, overrideAccess: false, user })
      expect((await save(author, 'Author after')).title).toBe('Author after')
      expect((await save(editor, 'Editor after')).title).toBe('Editor after')
    } finally {
      for (const placement of sidebar) await payload.update({ collection: 'ad-placements', id: placement.id, data: { enabled: placement.enabled } })
    }
  })

  it('a custom Ad slot block in the body keeps saving after its ad stops fitting', async () => {
    const payload = await getTestPayload()
    const author = await seed.loginAs('author')
    const editor = await seed.loginAs('editor')
    const blockAd = await makeCreative('ov-block', 'banner300x250')
    const own = await seed.post({
      author: author.id,
      layout: [
        { blockType: 'text', content: longBody(4) },
        { blockType: 'adSlot', creatives: [blockAd.id], slotIndex: seed.unique('blk'), slotType: types.banner300x250.id, source: 'custom' },
      ],
    })
    await payload.update({ collection: 'ad-creatives', id: blockAd.id, data: { slotTypes: [types.banner728x90.id] } })
    const stored = await payload.findByID({ collection: 'posts', depth: 0, id: own.id })
    for (const user of [author, editor]) {
      // only the title, and the whole stored body sent back as the admin form does
      await expect(payload.update({ collection: 'posts', id: own.id, data: { title: 'T1' }, overrideAccess: false, user })).resolves.toBeTruthy()
      await expect(
        payload.update({ collection: 'posts', id: own.id, data: { layout: stored.layout, title: 'T2' } as never, overrideAccess: false, user }),
      ).resolves.toBeTruthy()
    }
    // choosing a non-fitting ad for the block is still rejected
    const other = await makeCreative('ov-block-bad', 'banner970x250')
    const layout = (stored.layout ?? []).map((block) => (block.blockType === 'adSlot' ? { ...block, creatives: [other.id] } : block))
    await expect(payload.update({ collection: 'posts', id: own.id, data: { layout } as never, overrideAccess: false, user: editor })).rejects.toThrow()
  })

  it('restoring a version keeps the current ad settings for an author and brings the version\'s back for an editor', async () => {
    const payload = await getTestPayload()
    const author = await seed.loginAs('author')
    const editor = await seed.loginAs('editor')
    const own = await post({ top: { mode: 'off' } }, { author: author.id })
    await payload.update({ collection: 'posts', id: own.id, data: { title: 'Second title' }, overrideAccess: false, user: author })
    await payload.update({
      collection: 'posts',
      id: own.id,
      data: { adOverrides: { mode: 'off', sidebar: { mode: 'off' } } } as never,
      overrideAccess: false,
      user: editor,
    })
    const versions = await payload.findVersions({ collection: 'posts', depth: 0, sort: 'createdAt', where: { parent: { equals: own.id } } })
    const older = versions.docs.find((entry) => entry.version.adOverrides?.mode === 'default' && entry.version.adOverrides?.top?.mode === 'off')!
    expect(older).toBeTruthy()
    const current = () => payload.findByID({ collection: 'posts', depth: 0, id: own.id })

    await payload.restoreVersion({ collection: 'posts', depth: 0, id: older.id, overrideAccess: false, user: author })
    const kept = await current()
    expect(kept.adOverrides?.mode).toBe('off')
    expect(kept.adOverrides?.sidebar?.mode).toBe('off')
    // an author's draft save and a plain save keep them too
    await payload.update({ collection: 'posts', id: own.id, data: { title: 'Draft edit' }, draft: true, overrideAccess: false, user: author })
    expect((await payload.findByID({ collection: 'posts', depth: 0, draft: true, id: own.id })).adOverrides?.mode).toBe('off')

    await payload.restoreVersion({ collection: 'posts', depth: 0, id: older.id, overrideAccess: false, user: editor })
    const restored = await current()
    expect(restored.adOverrides?.mode).toBe('default')
    expect(restored.adOverrides?.top?.mode).toBe('off')
    expect(restored.adOverrides?.sidebar?.mode).toBe('default')
  })
})

describe('rendering overrides on a post', () => {
  it('"No ads": no ad markup, no AdPage, and Ad slot blocks are dropped', async () => {
    const doc = await seed.post({
      adOverrides: { mode: 'off' },
      layout: [
        { blockType: 'text', content: longBody(20) },
        { blockType: 'adSlot', creatives: [ads.mpu.id], slotIndex: 'blk-off', slotType: types.banner300x250.id, source: 'custom' },
      ],
    })
    const html = await renderPost(doc.slug)
    const dom = parseHtml(html)
    expect(dom.querySelector('.googleAds')).toBeNull()
    expect(dom.querySelector('.customAd')).toBeNull()
    expect(dom.querySelector('.ad-rail')).toBeNull()
    expect(dom.querySelector('.ps-rl')).toBeNull()
    expect(dom.querySelector('[data-ad-page]')).toBeNull()
    expect(dom.querySelector('#ad-slot-blk-off')).toBeNull()
    // sanity: the same post without the override has ads
    const plain = await post()
    expect(parseHtml(await renderPost(plain.slug)).querySelector('.googleAds')).not.toBeNull()
  })

  it('a position set to "Off" removes only that position', async () => {
    const doc = await post({ sidebar: { mode: 'off' } })
    const dom = parseHtml(await renderPost(doc.slug))
    expect(dom.querySelector('#ad-slot-6')).toBeNull()
    expect(dom.querySelector('#ad-slot-4')).toBeNull()
    expect(dom.querySelector('#ad-slot-1.googleAds')).not.toBeNull()
    expect(dom.querySelector('[data-ad-page]')).not.toBeNull()
  })

  it('sidebar "Custom ads" with only a 300x250 shows the MPU as a custom ad and no half page', async () => {
    const doc = await post({ sidebar: { creatives: [ads.mpu.id], mode: 'custom' } })
    const dom = parseHtml(await renderPost(doc.slug))
    expect(dom.querySelector('aside.ad-rail .ads-source-custom .customAd#ad-slot-6')).not.toBeNull()
    expect(dom.querySelector('#ad-slot-4')).toBeNull()
    expect(dom.querySelector('#ad-slot-1.googleAds')).not.toBeNull()
  })

  it('billboard "Custom ads" replaces the Google slot', async () => {
    const doc = await post({ top: { creatives: [ads.billboard.id], mode: 'custom' } })
    const dom = parseHtml(await renderPost(doc.slug))
    expect(dom.querySelector('#ad-slot-1.customAd')).not.toBeNull()
    expect(dom.querySelector('#ad-slot-1.googleAds')).toBeNull()
  })

  it('interstitial "Custom ads" renders the custom overlay', async () => {
    const doc = await post({ interstitial: { creatives: [ads.interstitial.id], mode: 'custom' } })
    const dom = parseHtml(await renderPost(doc.slug))
    expect(dom.querySelector('.ads-role-interstitial.ads-source-custom .customAd')).not.toBeNull()
    const off = parseHtml(await renderPost((await post({ interstitial: { mode: 'off' } })).slug))
    expect(off.querySelector('.ads-role-interstitial')).toBeNull()
  })

  it('in-article "Off" injects nothing; "Custom ads" injects the chosen ads', async () => {
    const off = parseHtml(await renderPost((await post({ inread: { mode: 'off' } })).slug))
    expect(off.querySelector('.ps-rl')).toBeNull()
    const custom = parseHtml(await renderPost((await post({ inread: { creatives: [ads.inread.id], mode: 'custom' } })).slug))
    expect(custom.querySelectorAll('.ps-rl > .customAd').length).toBe(5)
    expect(custom.querySelector('.ps-rl .googleAds')).toBeNull()
  })

  it('draft mode: overrides apply, "No ads" hides placements but keeps Ad slot blocks, no AdPage', async () => {
    const layout = [
      { blockType: 'text', content: longBody(20) },
      // a Google block: it stays in the body (and shows its placeholder) in draft mode; public pages drop it
      { blockType: 'adSlot', slotIndex: 'blk-draft', slotType: types.banner300x250.id },
    ]
    setDraftMode(true)
    const off = await seed.post({ adOverrides: { mode: 'off' }, layout })
    const offDom = parseHtml(await renderPost(off.slug))
    expect([...offDom.querySelectorAll('.googleAds')].map((el) => el.id)).toEqual(['ad-slot-blk-draft'])
    expect(offDom.querySelector('.ad-rail')).toBeNull()
    expect(offDom.querySelector('[data-ad-page]')).toBeNull()

    const custom = await seed.post({ adOverrides: { top: { creatives: [ads.billboard.id], mode: 'custom' } }, layout })
    const customDom = parseHtml(await renderPost(custom.slug))
    expect(customDom.querySelector('#ad-slot-1.customAd')).not.toBeNull()
    expect(customDom.querySelector('[data-ad-page]')).toBeNull()
  })
})

describe('rendering overrides on a page', () => {
  it('"No ads" removes every ad and the AdPage', async () => {
    const page = await seed.page({
      adOverrides: { mode: 'off' },
      layout: [{ blockType: 'adSlot', creatives: [ads.mpu.id], slotIndex: 'blk-page', slotType: types.banner300x250.id, source: 'custom' }],
    })
    const dom = parseHtml(await renderPageDoc(page.slug))
    expect(dom.querySelector('.googleAds')).toBeNull()
    expect(dom.querySelector('.customAd')).toBeNull()
    expect(dom.querySelector('[data-ad-page]')).toBeNull()
    const plain = await seed.page()
    expect(parseHtml(await renderPageDoc(plain.slug)).querySelector('#ad-slot-1.googleAds')).not.toBeNull()
  })

  it('a billboard override shows the chosen ad', async () => {
    const page = await seed.page({ adOverrides: { top: { creatives: [ads.billboard.id], mode: 'custom' } } })
    const dom = parseHtml(await renderPageDoc(page.slug))
    expect(dom.querySelector('#ad-slot-1.customAd')).not.toBeNull()
    expect(dom.querySelector('#ad-slot-1.googleAds')).toBeNull()
  })
})

import '../helpers/nextMocks'

import React from 'react'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { loadAds } from '@/ads/data'
import CategoryPage from '@/app/(frontend)/category/[slug]/page'
import HomePage from '@/app/(frontend)/page'
import PostPage from '@/app/(frontend)/posts/[slug]/page'
import { CACHE_TAGS } from '@/utilities/cacheTags'

import { nextSpies, resetNextMocks, setDraftMode } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'
import { lexical, paragraph, text } from '../helpers/base'
import { parseHtml, renderPage } from '../helpers/render'

// The client component renders nothing; a marker shows its props.
vi.mock('@/ads/client/AdPage', () => ({
  AdPage: ({ pageType, targeting }: { pageType: string; targeting: Record<string, string> }) =>
    React.createElement('i', { 'data-ad-page': pageType, 'data-targeting': JSON.stringify(targeting) }),
}))
vi.mock('@/analytics/client/TrackArticle', () => ({ TrackArticle: () => null }))
vi.mock('@/analytics/client/AnalyticsRoot', () => ({ AnalyticsRoot: () => null }))

const seed = setupSeed()
let original: { enabled?: boolean | null; gptPath?: string | null }
let reading: { homepage?: unknown; homepageDisplays?: unknown }

async function showPostsOnHome() {
  const payload = await getTestPayload()
  await payload.updateGlobal({ slug: 'site-settings', data: { homepage: null, homepageDisplays: 'latestPosts' } as never })
}

async function setAds(data: { enabled: boolean; gptPath: string }) {
  const payload = await getTestPayload()
  await payload.updateGlobal({ slug: 'ad-settings', data })
}

const longBody = (n: number) =>
  lexical(...Array.from({ length: n }, (_, i) => paragraph(text(`Paragraph number ${i + 1}`))))

beforeAll(async () => {
  const payload = await getTestPayload()
  const current = await payload.findGlobal({ slug: 'ad-settings' })
  original = { enabled: current.enabled, gptPath: current.gptPath }
  const site = await payload.findGlobal({ depth: 0, slug: 'site-settings' })
  reading = { homepage: site.homepage, homepageDisplays: site.homepageDisplays }
})

afterAll(async () => {
  const payload = await getTestPayload()
  await payload.updateGlobal({ slug: 'site-settings', data: reading as never })
  await setAds({ enabled: Boolean(original.enabled), gptPath: original.gptPath ?? '' })
})

beforeEach(() => resetNextMocks())

const renderPost = (slug: string) => renderPage(PostPage, { params: { slug }, searchParams: {} })

async function postWithBody(extra: Record<string, unknown> = {}) {
  return seed.post({
    layout: [{ blockType: 'text', content: longBody(20) }],
    ...extra,
  })
}

describe('loadAds', () => {
  it('is null when disabled; without a GPT path ads are on but Google is not', async () => {
    await setAds({ enabled: false, gptPath: '123/site' })
    expect(await loadAds()).toBeNull()
    await setAds({ enabled: true, gptPath: '   ' })
    expect((await loadAds())?.googleEnabled).toBe(false)
    await setAds({ enabled: true, gptPath: '123/site' })
    expect((await loadAds())?.googleEnabled).toBe(true)
  })

  it('returns settings, slot types and enabled placements when on', async () => {
    await setAds({ enabled: true, gptPath: '123/site' })
    const data = await loadAds()
    expect(data?.settings.gptPath).toBe('123/site')
    expect(data?.slotTypes.length).toBeGreaterThanOrEqual(13)
    expect(data?.placements.every((placement) => typeof placement.slotType === 'object')).toBe(true)
    // the disabled Skin placement is not loaded
    expect(data?.placements.some((placement) => placement.region === 'skin')).toBe(false)
  })

  it('clears the ads cache tag when ad settings or placements change', async () => {
    const payload = await getTestPayload()
    nextSpies.revalidateTag.mockClear()
    await setAds({ enabled: true, gptPath: '123/site' })
    expect(nextSpies.revalidateTag).toHaveBeenCalledWith(CACHE_TAGS.ads, { expire: 0 })
    nextSpies.revalidateTag.mockClear()
    const [placement] = (await payload.find({ collection: 'ad-placements', limit: 1 })).docs
    await payload.update({ collection: 'ad-placements', id: placement.id, data: { order: placement.order ?? 0 } })
    expect(nextSpies.revalidateTag).toHaveBeenCalledWith(CACHE_TAGS.ads, { expire: 0 })
  })
})

describe('ads off: nothing ad related is output', () => {
  beforeAll(() => setAds({ enabled: false, gptPath: '123/site' }))

  it('post page has no containers, no AdPage and no editor-placed ad slot blocks', async () => {
    const payload = await getTestPayload()
    const [slotType] = (await payload.find({ collection: 'ad-slot-types', limit: 1, where: { name: { equals: 'banner300x250' } } })).docs
    const post = await seed.post({
      layout: [
        { blockType: 'text', content: longBody(12) },
        { blockType: 'adSlot', slotIndex: 'manual', slotType: slotType.id },
      ],
    })
    const html = await renderPost(post.slug)
    expect(html).not.toContain('googleAds')
    expect(html).not.toContain('code-block')
    expect(html).not.toContain('data-ad-page')
    expect(html).not.toContain('ad-rail')
  })

  it('home page has no ad output either', async () => {
    await showPostsOnHome()
    const html = await renderPage(HomePage, { searchParams: {} })
    expect(html).not.toContain('googleAds')
    expect(html).not.toContain('data-ad-page')
  })
})

describe('ads on', () => {
  beforeAll(() => setAds({ enabled: true, gptPath: '123/site' }))

  it('post page: regions, rail, in-read slots 1 to 5 and targeting', async () => {
    const parent = await seed.category({ name: 'Culture Parent' })
    const child = await seed.category({ parent: parent.id })
    const post = await postWithBody({ categories: [child.id] })
    const doc = parseHtml(await renderPost(post.slug))

    const ids = [...doc.querySelectorAll('.googleAds')].map((el) => el.id)
    // top billboard, sticky footer, interstitial, sidebar MPU and half page, then five in-read slots
    for (const id of ['ad-slot-1', 'ad-slot-2', 'ad-slot-3', 'ad-slot-6', 'ad-slot-4']) expect(ids).toContain(id)
    const inread = ids.filter((id) => id.startsWith('ad-slot-inread'))
    expect(inread).toEqual(['ad-slot-inread1', 'ad-slot-inread2', 'ad-slot-inread3', 'ad-slot-inread4', 'ad-slot-inread5'])
    expect(new Set(ids).size).toBe(ids.length)
    expect(doc.querySelectorAll('.ps-rl').length).toBe(5)

    // the paragraphs are all still there, split around the ads
    expect(doc.body.textContent).toContain('Paragraph number 20')
    expect(doc.querySelectorAll('.layout > section').length).toBeGreaterThan(5)

    // sidebar rail in the theme, top region before the article
    expect(doc.querySelector('aside#secondary.ad-rail #ad-slot-6')).not.toBeNull()
    const top = doc.querySelector('.ads-region-top')!
    const article = doc.querySelector('article')!
    expect(top.compareDocumentPosition(article) & 4 /* FOLLOWING */).toBeTruthy()
    expect(doc.querySelector('.ads-region-sticky-footer #ad-slot-2')).not.toBeNull()
    expect(doc.querySelector('.ads-role-interstitial #ad-slot-3')).not.toBeNull()

    const marker = doc.querySelector('[data-ad-page]')!
    expect(marker.getAttribute('data-ad-page')).toBe('post')
    const targeting = JSON.parse(marker.getAttribute('data-targeting')!)
    expect(targeting.artid).toBe(post.id)
    expect(targeting.url).toBe(`/posts/${post.slug}`)
    expect(targeting.sect).toBe(`${parent.slug} ${child.slug}`)
    expect(targeting.cat).toBe(child.slug)
  })

  it('honours category exclusion on a placement', async () => {
    const payload = await getTestPayload()
    const category = await seed.category()
    const [billboard] = (await payload.find({ collection: 'ad-placements', where: { slotIndex: { equals: '1' } } })).docs
    await payload.update({ collection: 'ad-placements', id: billboard.id, data: { categoriesExclude: [category.id] } })
    try {
      const post = await postWithBody({ categories: [category.id] })
      expect(await renderPost(post.slug)).not.toContain('id="ad-slot-1"')
      const other = await postWithBody()
      expect(await renderPost(other.slug)).toContain('id="ad-slot-1"')
    } finally {
      await payload.update({ collection: 'ad-placements', id: billboard.id, data: { categoriesExclude: [] } })
    }
  })

  it('a short post gets no in-read ad in its last two units', async () => {
    const post = await seed.post({ layout: [{ blockType: 'text', content: longBody(3) }] })
    const ids = [...parseHtml(await renderPost(post.slug)).querySelectorAll('.googleAds')].map((el) => el.id)
    expect(ids.filter((id) => id.includes('inread'))).toEqual(['ad-slot-inread1'])
  })

  it('draft mode: dashed placeholders only, no AdPage, body untouched', async () => {
    const post = await postWithBody()
    setDraftMode(true)
    const html = await renderPost(post.slug)
    const doc = parseHtml(html)
    expect(doc.querySelector('[data-ad-page]')).toBeNull()
    expect(doc.querySelectorAll('.googleAds').length).toBeGreaterThan(0)
    expect([...doc.querySelectorAll('.googleAds')].some((el) => el.id.includes('inread'))).toBe(false)
  })

  it('home page: billboard but no sidebar; targeting is the homepage values', async () => {
    await showPostsOnHome()
    const doc = parseHtml(await renderPage(HomePage, { searchParams: {} }))
    const ids = [...doc.querySelectorAll('.googleAds')].map((el) => el.id)
    expect(ids).toContain('ad-slot-1')
    expect(ids).not.toContain('ad-slot-6')
    expect(doc.querySelector('.ad-rail')).toBeNull()
    expect(JSON.parse(doc.querySelector('[data-ad-page]')!.getAttribute('data-targeting')!)).toEqual({
      artid: '00000',
      cat: 'home-home',
      parent: '',
      sect: 'home',
      sub: '',
      url: '/',
    })
  })

  it('category archive: sidebar rail and category targeting', async () => {
    const category = await seed.category()
    await seed.post({ categories: [category.id] })
    const doc = parseHtml(await renderPage(CategoryPage, { params: { slug: category.slug }, searchParams: {} }))
    expect(doc.querySelector('aside.ad-rail #ad-slot-6')).not.toBeNull()
    const targeting = JSON.parse(doc.querySelector('[data-ad-page]')!.getAttribute('data-targeting')!)
    expect(targeting).toMatchObject({ artid: category.id, cat: category.slug, sect: category.slug })
  })
})

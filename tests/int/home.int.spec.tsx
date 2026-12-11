import '../helpers/nextMocks'

import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import CatchAllPage from '@/app/(frontend)/[...slug]/page'
import HomePage from '@/app/(frontend)/page'
import { latestPostsLimit, loadLatestPosts } from '@/frontend/data/posts'
import { loadSitemap } from '@/frontend/data/seo'
import type { Page } from '@/payload-types'
import { seed as runSeed } from '@/seed'
import { ensureImage, homeImages, homeLayout, postSections, sectionCategories, seedFrontPage, storeRemoteImage } from '@/seedHome'

import { authHeaders } from '../helpers/app'
import { expectRedirect, resetNextMocks, setDraftMode, setHeaders } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'
import { parseHtml, renderPage, renderServer } from '../helpers/render'

// Pages render through the sync RenderLayout wrapper, which the node renderer cannot suspend in, so
// the async query is stubbed for page renders; its own test below uses the real component.
vi.mock('@/frontend/LatestPostsQuery', () => ({
  LatestPostsQuery: ({ children }: { children: (posts: unknown[]) => React.ReactNode }) => <>{children([])}</>,
}))

const seed = setupSeed()
beforeEach(resetNextMocks)
afterEach(() => vi.unstubAllGlobals())

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

async function editorConfig() {
  const { editorConfigFactory } = await import('@payloadcms/richtext-lexical')
  return editorConfigFactory.default({ config: (await getTestPayload()).config })
}

async function pageBySlug(slug: string): Promise<Page | undefined> {
  const payload = await getTestPayload()
  return (await payload.find({ collection: 'pages', depth: 0, draft: true, limit: 1, where: { slug: { equals: slug } } })).docs[0]
}

const READING = ['homepageDisplays', 'homepage', 'postsPage'] as const
async function withReading<T>(patch: Record<string, unknown>, fn: () => Promise<T>): Promise<T> {
  const payload = await getTestPayload()
  const before = (await payload.findGlobal({ depth: 0, slug: 'site-settings' })) as unknown as Record<string, unknown>
  const saved = Object.fromEntries(READING.map((key) => [key, before[key] ?? null]))
  await payload.updateGlobal({ data: patch as never, slug: 'site-settings' })
  try {
    return await fn()
  } finally {
    await payload.updateGlobal({ data: saved as never, slug: 'site-settings' })
  }
}

describe('seeded front page', () => {
  it('creates sections, a block-built Home, the Journal posts page and a Newsletter page', async () => {
    const payload = await getTestPayload()
    const home = await pageBySlug('home')
    const journal = await pageBySlug('journal')
    const newsletter = await pageBySlug('newsletter')
    expect(home).toMatchObject({ _status: 'published', template: 'landing', title: 'Home' })
    expect(home!.layout!.map((block) => block.blockType)).toEqual(['hero', 'featureCircles', 'latestPosts', 'coverBanner'])
    expect(journal).toMatchObject({ _status: 'published', title: 'Journal' })
    expect(newsletter!.layout!.map((block) => block.blockType)).toEqual(['text', 'formBlock'])
    const cats = await payload.find({ collection: 'categories', depth: 0, limit: 100, where: { slug: { in: sectionCategories.map((c) => c.slug) } } })
    expect(cats.docs.map((c) => c.slug).sort()).toEqual(sectionCategories.map((c) => c.slug).sort())
    // Demo posts list their section first, so cards use it as the label.
    const [kyoto] = (await payload.find({ collection: 'posts', depth: 1, draft: true, where: { slug: { equals: 'a-desk-with-a-view-in-kyoto' } } })).docs
    expect((kyoto.categories![0] as { slug: string }).slug).toBe(postSections['a-desk-with-a-view-in-kyoto'][0])
  })

  it('is idempotent and never touches existing pages', async () => {
    const payload = await getTestPayload()
    const count = async () => (await payload.count({ collection: 'pages', trash: true })).totalDocs
    const before = await count()
    const result = await seedFrontPage(payload, await editorConfig(), undefined)
    expect(result.created).toBe(false)
    expect(result.homeId).toBe((await pageBySlug('home'))!.id)
    await runSeed(payload)
    expect(await count()).toBe(before)
  })

  /** Points Reading back at the seeded Home and Journal (the fresh-database state). */
  async function seededReading() {
    const payload = await getTestPayload()
    await payload.updateGlobal({
      data: { homepage: (await pageBySlug('home'))?.id ?? null, homepageDisplays: 'staticPage', postsPage: (await pageBySlug('journal'))?.id ?? null },
      slug: 'site-settings',
    })
  }
  async function clearReading(patch: Record<string, unknown> = {}) {
    const payload = await getTestPayload()
    await payload.updateGlobal({ data: { homepage: null, homepageDisplays: 'latestPosts', postsPage: null, ...patch } as never, slug: 'site-settings' })
  }

  it('recreates a deleted Home page and points untouched Reading settings at it', async () => {
    const payload = await getTestPayload()
    await clearReading()
    try {
      await payload.delete({ collection: 'pages', id: (await pageBySlug('home'))!.id, trash: false })
      const result = await seedFrontPage(payload, await editorConfig(), undefined)
      expect(result.created).toBe(true)
      const settings = await payload.findGlobal({ depth: 0, slug: 'site-settings' })
      expect(settings).toMatchObject({ homepage: result.homeId, homepageDisplays: 'staticPage', postsPage: result.journalId })
    } finally {
      await seededReading()
    }
  })

  it('leaves Reading alone when an editor already chose a front page', async () => {
    const payload = await getTestPayload()
    const other = await seed.page()
    await clearReading({ homepage: other.id, homepageDisplays: 'staticPage' })
    try {
      await payload.delete({ collection: 'pages', id: (await pageBySlug('home'))!.id, trash: false })
      const result = await seedFrontPage(payload, await editorConfig(), undefined)
      expect(result.created).toBe(true)
      expect((await payload.findGlobal({ depth: 0, slug: 'site-settings' })).homepage).toBe(other.id)
    } finally {
      await seededReading()
    }
  })

  it('creates Journal and Newsletter when they are missing and reuses the Newsletter form', async () => {
    // A fake Payload: both pages are linked from the seeded menus, so the real ones cannot be deleted.
    const calls: { collection: string; data?: Record<string, unknown> }[] = []
    const fake = {
      create: async (args: { collection: string; data: Record<string, unknown> }) => {
        calls.push(args)
        return { id: calls.length + 100 }
      },
      find: async (args: { collection: string; where: { slug?: { equals: string } } }) => {
        if (args.collection === 'forms') return { docs: [{ id: 42 }] }
        return { docs: args.where.slug?.equals === 'home' ? [{ id: 7 }] : [] }
      },
    }
    const result = await seedFrontPage(fake as never, await editorConfig(), '9')
    expect(result).toEqual({ created: false, homeId: 7, journalId: 101, newsletterId: 102 })
    expect(calls.map((c) => c.data?.slug)).toEqual(['journal', 'newsletter'])
    expect(calls[0].data).toMatchObject({ _status: 'published', author: '9', title: 'Journal' })
    expect((calls[1].data!.layout as { blockType: string; form?: string }[])[1]).toEqual({ blockType: 'formBlock', form: 42 })
  })

  it('homeLayout leaves images empty when a download failed', () => {
    const layout = homeLayout({}, '/journal')
    expect(layout[0]).toMatchObject({ blockType: 'hero', image: null })
    expect(layout[2]).toMatchObject({ blockType: 'latestPosts', viewAllUrl: '/journal' })
    expect(Object.keys(homeImages)).toEqual(['hero', 'loungers', 'shore', 'skyline', 'watch'])
  })
})

describe('home images', () => {
  const image = (name: string) => ({ alt: `Test image ${name}`, filename: `${name}.png`, url: `https://example.test/${name}.png` })

  it('reuses an existing image by filename or alt text', async () => {
    const payload = await getTestPayload()
    const existing = await seed.media()
    expect(await ensureImage(payload, { alt: existing.alt, filename: 'nope.png', url: 'https://example.test/x' })).toBe(existing.id)
  })

  it('downloads a missing image under its filename', async () => {
    const payload = await getTestPayload()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(PNG, { headers: { 'content-type': 'image/png; charset=binary' }, status: 200 })))
    const name = seed.unique('home-img')
    const id = await ensureImage(payload, image(name))
    expect(id).toBeTypeOf('string')
    seed.track('media', id!)
    const doc = await payload.findByID({ collection: 'media', id: id! })
    expect(doc.alt).toBe(`Test image ${name}`)
    expect(doc.mimeType).toBe('image/png')
  })

  it('warns and returns nothing when the download fails or throws', async () => {
    const payload = await getTestPayload()
    const warn = vi.spyOn(payload.logger, 'warn').mockImplementation(() => undefined)
    try {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('gone', { status: 404 })))
      expect(await storeRemoteImage(payload, image('missing'))).toBeUndefined()
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('Could not fetch image (404)'))
      vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))))
      expect(await storeRemoteImage(payload, image('offline'))).toBeUndefined()
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('Could not store image'))
    } finally {
      warn.mockRestore()
    }
  })
})

describe('latest posts', () => {
  it('clamps the block count', () => {
    expect(latestPostsLimit(undefined)).toBe(4)
    expect(latestPostsLimit(null)).toBe(4)
    expect(latestPostsLimit('')).toBe(4)
    expect(latestPostsLimit('abc')).toBe(4)
    expect(latestPostsLimit(0)).toBe(1)
    expect(latestPostsLimit(99)).toBe(12)
    expect(latestPostsLimit(2.7)).toBe(2)
  })

  it('lists the newest visible posts, optionally from one category', async () => {
    const payload = await getTestPayload()
    const cat = await seed.category()
    const older = await seed.post({ categories: [cat.id], publishedAt: '2031-01-01T00:00:00.000Z' })
    const newer = await seed.post({ categories: [cat.id], publishedAt: '2031-02-01T00:00:00.000Z' })
    const priv = await seed.post({ categories: [cat.id], publishedAt: '2031-03-01T00:00:00.000Z', visibility: 'private' })
    const inCat = await loadLatestPosts({ category: cat.id, limit: 5, payload })
    expect(inCat.map((p) => p.id)).toEqual([newer.id, older.id])
    expect((await loadLatestPosts({ category: { id: cat.id }, limit: 1, payload })).map((p) => p.id)).toEqual([newer.id])
    expect((await loadLatestPosts({ payload })).length).toBeLessThanOrEqual(4)

    const { headers } = await authHeaders(seed, 'editor')
    setHeaders(headers)
    expect((await loadLatestPosts({ category: cat.id, payload })).map((p) => p.id)).toContain(priv.id)
  })

  it('LatestPostsQuery hands the posts to its render function', async () => {
    const cat = await seed.category()
    const one = await seed.post({ categories: [cat.id], title: 'Query Story' })
    const { LatestPostsQuery } = await vi.importActual<typeof import('@/frontend/LatestPostsQuery')>('@/frontend/LatestPostsQuery')
    const html = await renderServer(LatestPostsQuery as never, {
      block: { blockType: 'latestPosts', category: cat.id, limit: 3 },
      children: (posts: { id: number; title: string }[]) => <ul>{posts.map((p) => <li key={p.id}>{p.title}</li>)}</ul>,
    } as never)
    expect(parseHtml(html).querySelector('li')!.textContent).toBe(one.title)
  })
})

describe('front page routing', () => {
  it('renders the static Home at / with the site title as h1 and the landing blocks', async () => {
    const payload = await getTestPayload()
    const home = (await pageBySlug('home'))!
    await withReading({ homepage: home.id, homepageDisplays: 'staticPage' }, async () => {
      const doc = parseHtml(await renderPage(HomePage, { searchParams: {} }))
      const settings = await payload.findGlobal({ depth: 0, slug: 'site-settings' })
      expect(doc.querySelector('h1')!.textContent).toBe(settings.siteTitle)
      expect(doc.querySelector('article')!.getAttribute('data-template')).toBe('landing')
      expect(doc.querySelectorAll('.layout > .block')).toHaveLength(4)
    })
  })

  it('redirects the Home page path to / for visitors and renders it in draft mode', async () => {
    const home = (await pageBySlug('home'))!
    await withReading({ homepage: home.id, homepageDisplays: 'staticPage' }, async () => {
      await expectRedirect(renderPage(CatchAllPage, { params: { slug: ['home'] }, searchParams: {} }), '/', { permanent: false })
      setDraftMode(true)
      const doc = parseHtml(await renderPage(CatchAllPage, { params: { slug: ['home'] }, searchParams: {} }))
      expect(doc.querySelector('h1.index-title')).not.toBeNull()
    })
  })

  it('keeps the front page out of the sitemap', async () => {
    const payload = await getTestPayload()
    const home = (await pageBySlug('home'))!
    await withReading({ homepage: home.id, homepageDisplays: 'staticPage' }, async () => {
      const urls = (await loadSitemap(payload)).map((e) => e.url)
      expect(urls.some((u) => u.endsWith('/home'))).toBe(false)
      expect(urls.some((u) => u.endsWith('/journal'))).toBe(true)
    })
    await withReading({ homepageDisplays: 'latestPosts' }, async () => {
      expect((await loadSitemap(payload)).some((e) => e.url.endsWith('/home'))).toBe(true)
    })
  })
})

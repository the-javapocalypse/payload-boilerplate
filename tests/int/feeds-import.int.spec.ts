import '../helpers/nextMocks'

import { readFileSync } from 'node:fs'
import path from 'node:path'

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Payload } from 'payload'

import PostPage, { generateMetadata as postMeta } from '@/app/(frontend)/posts/[slug]/page'
import { feedRunEndpoint } from '@/feeds/endpoints'
import { importFeed } from '@/feeds/importFeed'
import { FetchError, type Fetcher } from '@/feeds/safeFetch'

import { resetNextMocks } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'

void PostPage

const dir = path.join(__dirname, '../fixtures/feeds')
const read = (name: string) => readFileSync(path.join(dir, name))
const PIXEL = read('pixel.png')

// What the "internet" serves. Anything else fails like an unreachable host.
const SERVED: Record<string, { body: Buffer; contentType: string }> = {
  'https://feeds.test/rss2.xml': { body: read('rss2.xml'), contentType: 'application/rss+xml' },
  'https://feeds.test/atom.xml': { body: read('atom.xml'), contentType: 'application/atom+xml' },
  'https://feeds.test/media-rss.xml': { body: read('media-rss.xml'), contentType: 'application/rss+xml' },
  'https://feeds.test/no-guid.xml': { body: read('no-guid.xml'), contentType: 'application/rss+xml' },
  'https://feeds.test/malicious.xml': { body: read('malicious.xml'), contentType: 'application/rss+xml' },
  'https://feeds.test/broken.xml': { body: read('broken.xml'), contentType: 'application/rss+xml' },
  'https://example.test/img/enclosure.png': { body: PIXEL, contentType: 'image/png' },
  'https://media.example.test/media-content.png': { body: PIXEL, contentType: 'image/png' },
  'https://example.test/posts/second': {
    body: Buffer.from('<html><head><meta property="og:image" content="/og.png"></head></html>'),
    contentType: 'text/html',
  },
  'https://example.test/og.png': { body: PIXEL, contentType: 'image/png' },
}

const requested: string[] = []
const fixtureFetcher: Fetcher = async (url) => {
  requested.push(url)
  const hit = SERVED[url]
  if (!hit) throw new FetchError('Could not connect', 'network')
  return { body: hit.body, contentType: hit.contentType, status: 200, url }
}

// The default fetcher (used by the endpoint and the job handler) is the fixture one: no network in tests.
vi.mock('@/feeds/safeFetch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/feeds/safeFetch')>()
  return { ...actual, safeFetch: (url: string, options: never) => (globalThis as { __feedFetcher?: Fetcher }).__feedFetcher!(url, options) }
})
;(globalThis as { __feedFetcher?: Fetcher }).__feedFetcher = fixtureFetcher

const seed = setupSeed()
const feedIds: string[] = []
let payload: Payload

async function makeFeed(file: string, extra: Record<string, unknown> = {}) {
  payload ??= await getTestPayload()
  const feed = await payload.create({
    collection: 'feeds',
    data: { title: `Feed ${file}`, url: `https://feeds.test/${file}`, ...extra } as never,
    depth: 0,
  })
  feedIds.push(String(feed.id))
  return feed
}

async function postsOf(feedId: string | number) {
  const found = await payload.find({
    collection: 'posts',
    depth: 0,
    draft: true,
    limit: 100,
    overrideAccess: true,
    sort: 'title',
    trash: true,
    where: { 'feedSource.feed': { equals: String(feedId) } },
  })
  return found.docs
}

async function lastRun(feedId: string | number) {
  return (await payload.findByID({ collection: 'feeds', id: feedId, depth: 0 })) as never as {
    lastRun?: { at?: string; created?: number; failed?: number; message?: string; nextRunAt?: string; skipped?: number; status?: string }
    lockedUntil?: string | null
  }
}

beforeEach(async () => {
  payload = await getTestPayload()
  requested.length = 0
  resetNextMocks()
})

afterAll(async () => {
  payload ??= await getTestPayload()
  for (const id of feedIds) {
    const posts = await payload.find({ collection: 'posts', depth: 0, limit: 200, overrideAccess: true, trash: true, where: { 'feedSource.feed': { equals: id } } })
    for (const post of posts.docs) {
      const hero = typeof post.hero === 'object' ? post.hero?.id : post.hero
      await payload.delete({ collection: 'posts', id: post.id, overrideAccess: true, trash: false }).catch(() => undefined)
      if (hero) await payload.delete({ collection: 'media', id: hero, overrideAccess: true }).catch(() => undefined)
    }
    await payload.delete({ collection: 'feeds', id, overrideAccess: true }).catch(() => undefined)
  }
  await payload.delete({ collection: 'payload-jobs', where: { taskSlug: { in: ['importFeed', 'queueDueFeeds'] } }, overrideAccess: true }).catch(() => undefined)
})

describe('importFeed', () => {
  it('creates posts with author, categories, tags, status, hero media, body and feedSource', async () => {
    const author = await seed.author()
    const category = await seed.category()
    const tag = await seed.tag()
    const feed = await makeFeed('rss2.xml', { defaultAuthor: author.id, defaultCategories: [category.id], defaultTags: [tag.id] })

    const summary = await importFeed(payload, feed.id, { fetcher: fixtureFetcher })
    expect(summary).toMatchObject({ created: 3, failed: 0, skipped: 0, status: 'ok' })

    const posts = await postsOf(feed.id)
    expect(posts.map((post) => post.title)).toEqual(['First post', 'Second post', 'Third post'])
    for (const post of posts) {
      expect(post._status).toBe('draft')
      expect(typeof post.author === 'object' ? post.author?.id : post.author).toBe(author.id)
      expect((post.categories ?? []).map((c) => (typeof c === 'object' ? c.id : c))).toEqual([category.id])
      expect((post.tags ?? []).map((t) => (typeof t === 'object' ? t.id : t))).toEqual([tag.id])
      expect(post.feedSource).toMatchObject({ canonical: false, feed: String(feed.id) })
      expect(post.slug).toBeTruthy()
    }
    const third = posts.find((post) => post.title === 'Third post')!
    expect(third.feedSource).toMatchObject({ guid: 'example-guid-3', sourceUrl: 'https://example.test/posts/third' })
    expect(third.excerpt).toBe('Summary of the third post.')
    expect(third.publishedAt).toBe('2024-01-03T10:00:00.000Z')

    // Hero: enclosure for the third post (a real media document), og:image of the page for the second, none for the first.
    const hero = await payload.findByID({ collection: 'media', id: third.hero as string, depth: 0 })
    expect(hero).toMatchObject({ alt: 'Third post', caption: 'Image: example.test', mimeType: 'image/png' })
    const second = posts.find((post) => post.title === 'Second post')!
    expect(second.hero).toBeTruthy()
    expect(posts.find((post) => post.title === 'First post')!.hero).toBeFalsy()

    // Body is a text block holding a Lexical state with the sanitised HTML.
    const body = JSON.stringify(third.layout)
    expect(third.layout?.[0]?.blockType).toBe('text')
    expect(body).toContain('Full body of the ')
    expect(body).toContain('https://example.test/relative/link')
    expect(body).not.toContain('<img')

    const run = await lastRun(feed.id)
    expect(run.lastRun).toMatchObject({ created: 3, failed: 0, skipped: 0, status: 'ok' })
    expect(run.lastRun?.at).toBeTruthy()
    expect(Date.parse(run.lastRun!.nextRunAt!)).toBeGreaterThan(Date.parse(run.lastRun!.at!))
    expect(run.lockedUntil ?? null).toBeNull()
  })

  it('a rerun creates nothing (idempotent) and a new item shows up next time', async () => {
    const feed = await makeFeed('rss2.xml')
    await importFeed(payload, feed.id, { fetcher: fixtureFetcher })
    const again = await importFeed(payload, feed.id, { fetcher: fixtureFetcher })
    expect(again).toMatchObject({ created: 0, failed: 0, skipped: 3, status: 'ok' })
    expect(await postsOf(feed.id)).toHaveLength(3)

    // A post trashed by an editor is not re-imported either.
    const [first] = await postsOf(feed.id)
    await payload.update({ collection: 'posts', id: first.id, data: { deletedAt: new Date().toISOString() } as never, draft: true, depth: 0 })
    expect(await importFeed(payload, feed.id, { fetcher: fixtureFetcher })).toMatchObject({ created: 0, skipped: 3 })
  })

  it('respects maxItemsPerRun (newest first)', async () => {
    const feed = await makeFeed('rss2.xml', { maxItemsPerRun: 2 })
    const summary = await importFeed(payload, feed.id, { fetcher: fixtureFetcher })
    expect(summary).toMatchObject({ created: 2, skipped: 0, status: 'ok' })
    expect((await postsOf(feed.id)).map((post) => post.title)).toEqual(['Second post', 'Third post'])
  })

  it('publishes, uses the import time, excerpt mode, source link and canonical when configured', async () => {
    const feed = await makeFeed('atom.xml', { contentMode: 'excerpt', featuredImage: 'none', importStatus: 'published', setCanonical: true, useItemDate: false })
    const before = Date.now()
    const summary = await importFeed(payload, feed.id, { fetcher: fixtureFetcher })
    expect(summary).toMatchObject({ created: 2, status: 'ok' })
    const posts = await postsOf(feed.id)
    const two = posts.find((post) => post.title === 'Atom entry two')!
    expect(two._status).toBe('published')
    expect(Date.parse(two.publishedAt!)).toBeGreaterThanOrEqual(before - 1000)
    expect(two.feedSource).toMatchObject({ canonical: true, sourceUrl: 'https://atom.example.test/entries/two' })
    const body = JSON.stringify(two.layout)
    expect(body).toContain('Summary of entry two.')
    expect(body).toContain('Read the original')
    expect(body).not.toContain('Body of entry')
    expect(requested.filter((url) => /\.(png|jpg)$/.test(url))).toEqual([])

    // The public page points search engines at the original.
    const meta = await postMeta({ params: Promise.resolve({ slug: two.slug }), searchParams: Promise.resolve({}) })
    expect(meta.alternates?.canonical).toBe('https://atom.example.test/entries/two')
  })

  it('does not set a canonical on posts from feeds without the option', async () => {
    const feed = await makeFeed('atom.xml', { featuredImage: 'none', importStatus: 'published' })
    await importFeed(payload, feed.id, { fetcher: fixtureFetcher })
    const post = (await postsOf(feed.id)).find((p) => p.title === 'Atom entry two')!
    const meta = await postMeta({ params: Promise.resolve({ slug: post.slug }), searchParams: Promise.resolve({}) })
    expect(meta.alternates).toBeUndefined()
  })

  it('uses media:content for the hero of Media RSS items and appends the source line', async () => {
    const feed = await makeFeed('media-rss.xml', { appendSourceLink: true })
    const summary = await importFeed(payload, feed.id, { fetcher: fixtureFetcher })
    expect(summary.created).toBe(2)
    expect(requested).toContain('https://media.example.test/media-content.png')
    const withMedia = (await postsOf(feed.id)).find((post) => post.title === 'With media content')!
    expect(withMedia.hero).toBeTruthy()
    expect(JSON.stringify(withMedia.layout)).toContain('Originally published at')
    // The second item's thumbnail is not served: it is imported without an image and still counts as ok.
    const thumbOnly = (await postsOf(feed.id)).find((post) => post.title === 'With thumbnail only')!
    expect(thumbOnly.hero).toBeFalsy()
  })

  it('stores sanitised content only for hostile feeds', async () => {
    const feed = await makeFeed('malicious.xml', { featuredImage: 'none' })
    await importFeed(payload, feed.id, { fetcher: fixtureFetcher })
    const [post] = await postsOf(feed.id)
    const body = JSON.stringify(post.layout)
    expect(body).toContain('Safe text')
    expect(body).not.toMatch(/script|iframe|onerror|onclick|javascript:|alert\(/i)
  })

  it('dedupes items without a guid by link and reports the unidentifiable one', async () => {
    const feed = await makeFeed('no-guid.xml', { featuredImage: 'none' })
    const first = await importFeed(payload, feed.id, { fetcher: fixtureFetcher })
    expect(first).toMatchObject({ created: 1, failed: 1, status: 'partial' })
    expect(first.message).toContain('no guid or link')
    const posts = await postsOf(feed.id)
    expect(posts).toHaveLength(1)
    expect(posts[0].feedSource?.guid).toBe('https://noguid.example.test/one')
    expect(await importFeed(payload, feed.id, { fetcher: fixtureFetcher })).toMatchObject({ created: 0, skipped: 1, failed: 1 })
  })

  it('records an error for a broken feed and for an unreachable one, and releases the lock', async () => {
    const broken = await makeFeed('broken.xml')
    const summary = await importFeed(payload, broken.id, { fetcher: fixtureFetcher })
    expect(summary).toMatchObject({ created: 0, status: 'error' })
    const run = await lastRun(broken.id)
    expect(run.lastRun).toMatchObject({ status: 'error' })
    expect(run.lastRun?.message).toContain('not a valid')
    expect(run.lockedUntil ?? null).toBeNull()

    const missing = await makeFeed('does-not-exist.xml')
    const gone = await importFeed(payload, missing.id, { fetcher: fixtureFetcher })
    expect(gone.status).toBe('error')
    expect(gone.message).toContain('Could not fetch the feed')
    expect(gone.message).not.toMatch(/\bat .*\(.*:\d+:\d+\)/) // no stack traces
  })

  it('does not run twice at once (per-feed lock)', async () => {
    const feed = await makeFeed('rss2.xml')
    await payload.db.collections.feeds.updateOne({ _id: feed.id }, { $set: { lockedUntil: new Date(Date.now() + 60_000) } })
    const blocked = await importFeed(payload, feed.id, { fetcher: fixtureFetcher })
    expect(blocked).toMatchObject({ created: 0, status: 'running' })
    expect(requested).toEqual([])
    expect(await postsOf(feed.id)).toHaveLength(0)

    // An expired lock is taken over.
    await payload.db.collections.feeds.updateOne({ _id: feed.id }, { $set: { lockedUntil: new Date(Date.now() - 1000) } })
    expect(await importFeed(payload, feed.id, { fetcher: fixtureFetcher })).toMatchObject({ created: 3, status: 'ok' })
  })

  it('validates the feed URL and the item limit', async () => {
    await expect(makeFeed('x.xml', { url: 'ftp://example.com/feed' })).rejects.toThrow()
    await expect(makeFeed('x.xml', { url: 'javascript:alert(1)' })).rejects.toThrow()
    await expect(makeFeed('x.xml', { maxItemsPerRun: 500 })).rejects.toThrow()
  })
})

describe('scheduled import (jobs)', () => {
  it('queueDueFeeds queues due feeds on the feeds queue and importFeed jobs import them', async () => {
    const due = await makeFeed('rss2.xml', { featuredImage: 'none' })
    const disabled = await makeFeed('atom.xml', { enabled: false })
    const notYet = await makeFeed('media-rss.xml')
    await payload.update({ collection: 'feeds', id: notYet.id, data: { lastRun: { at: new Date().toISOString() } } as never, overrideAccess: true })

    await payload.jobs.queue({ queue: 'feeds', task: 'queueDueFeeds' } as never)
    await payload.jobs.run({ queue: 'feeds' })

    const queued = await payload.find({ collection: 'payload-jobs', depth: 0, limit: 50, overrideAccess: true, where: { taskSlug: { equals: 'importFeed' } } })
    const queuedIds = queued.docs.map((job) => (job.input as { feedId: string }).feedId)
    expect(queuedIds.filter((id) => id === String(due.id))).toHaveLength(1)
    expect(queuedIds).not.toContain(String(disabled.id))
    expect(queuedIds).not.toContain(String(notYet.id))
    expect(queued.docs.every((job) => job.queue === 'feeds')).toBe(true)

    await payload.jobs.run({ queue: 'feeds' })
    expect(await postsOf(due.id)).toHaveLength(3)
    expect((await lastRun(due.id)).lastRun).toMatchObject({ created: 3, status: 'ok' })
    expect(await postsOf(disabled.id)).toHaveLength(0)
    expect(await postsOf(notYet.id)).toHaveLength(0)

    // Just ran: not due again, nothing new is queued.
    await payload.jobs.queue({ queue: 'feeds', task: 'queueDueFeeds' } as never)
    await payload.jobs.run({ queue: 'feeds' })
    const pending = await payload.find({ collection: 'payload-jobs', depth: 0, overrideAccess: true, where: { and: [{ taskSlug: { equals: 'importFeed' } }, { completedAt: { exists: false } }] } })
    expect(pending.docs.filter((job) => (job.input as { feedId: string }).feedId === String(due.id))).toHaveLength(0)
  })

  it('registers the tasks, the feeds queue and the cron access function', () => {
    const tasks = (payload.config.jobs.tasks ?? []).map((task) => task.slug)
    expect(tasks).toEqual(expect.arrayContaining(['importFeed', 'queueDueFeeds', 'schedulePublish']))
    expect(payload.config.jobs.access?.run).toBeTypeOf('function')
    const autoRun = payload.config.jobs.autoRun
    expect(Array.isArray(autoRun) ? autoRun.map((entry) => entry.queue) : []).toEqual(expect.arrayContaining(['default', 'feeds']))
  })
})

describe('POST /api/feeds/:id/run', () => {
  const call = async (user: unknown, id: string | undefined) =>
    feedRunEndpoint.handler({ payload, routeParams: id ? { id } : {}, user } as never) as Promise<Response>

  it('answers 403 to anonymous visitors, authors and contributors, and never imports', async () => {
    const feed = await makeFeed('rss2.xml')
    expect((await call(null, String(feed.id))).status).toBe(403)
    expect((await call(await seed.loginAs('author'), String(feed.id))).status).toBe(403)
    expect((await call(await seed.loginAs('contributor'), String(feed.id))).status).toBe(403)
    expect(await postsOf(feed.id)).toHaveLength(0)
  })

  it('lets editors and administrators run it and returns the summary', async () => {
    const feed = await makeFeed('rss2.xml', { featuredImage: 'none' })
    const response = await call(await seed.loginAs('editor'), String(feed.id))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ created: 3, failed: 0, skipped: 0, status: 'ok' })

    const again = await call(await seed.loginAs('administrator'), String(feed.id))
    expect(await again.json()).toMatchObject({ created: 0, skipped: 3, status: 'ok' })
  })

  it('answers 404 for unknown feeds, 400 without an id, 409 while a run is going', async () => {
    const editor = await seed.loginAs('editor')
    expect((await call(editor, '64b64b64b64b64b64b64b64b')).status).toBe(404)
    expect((await call(editor, undefined)).status).toBe(400)
    const feed = await makeFeed('rss2.xml')
    await payload.db.collections.feeds.updateOne({ _id: feed.id }, { $set: { lockedUntil: new Date(Date.now() + 60_000) } })
    const response = await call(editor, String(feed.id))
    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({ status: 'running' })
  })

  it('is registered on the feeds collection', () => {
    const feeds = payload.config.collections.find((collection) => collection.slug === 'feeds')!
    expect(feeds.endpoints && feeds.endpoints.some((endpoint) => endpoint.path === '/:id/run' && endpoint.method === 'post')).toBe(true)
  })
})

describe('feeds collection access', () => {
  it('is admin/editor only', async () => {
    const feed = await makeFeed('rss2.xml')
    const author = await seed.loginAs('author')
    const editor = await seed.loginAs('editor')
    await expect(payload.find({ collection: 'feeds', overrideAccess: false, user: author })).rejects.toThrow()
    await expect(payload.find({ collection: 'feeds', overrideAccess: false })).rejects.toThrow()
    expect((await payload.find({ collection: 'feeds', overrideAccess: false, user: editor })).docs.length).toBeGreaterThan(0)
    await expect(payload.create({ collection: 'feeds', data: { title: 'x', url: 'https://x.test/' } as never, overrideAccess: false, user: author })).rejects.toThrow()
    // lastRun cannot be forged through the API.
    const updated = await payload.update({ collection: 'feeds', id: feed.id, data: { lastRun: { created: 99 }, lockedUntil: new Date().toISOString() } as never, overrideAccess: false, user: editor })
    expect((updated as never as { lastRun?: { created?: number } }).lastRun?.created).not.toBe(99)
  })

  it('feedSource cannot be set by authors through the API', async () => {
    const author = await seed.loginAs('author')
    const feed = await makeFeed('rss2.xml')
    const post = await payload.create({
      collection: 'posts',
      data: { feedSource: { canonical: true, feed: String(feed.id), guid: 'forged', sourceUrl: 'https://evil.test/' }, slug: seed.unique('forged'), title: 'Forged' } as never,
      draft: true,
      overrideAccess: false,
      user: author,
    })
    seed.track('posts', post.id)
    expect(post.feedSource?.feed ?? null).toBeNull()
    expect(post.feedSource?.canonical ?? false).toBe(false)
  })
})

import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { loadAdjacentPosts } from '@/frontend/data/posts'

let payload: Payload
const ids: (string)[] = []

const day = (n: number) => new Date(Date.UTC(2020, 0, n)).toISOString()

async function make(slug: string, extra: Record<string, unknown> = {}) {
  const { _status = 'published', ...rest } = extra
  const doc = await payload.create({
    collection: 'posts',
    data: { _status: 'draft', slug, title: `Adj ${slug}`, ...rest } as never,
    depth: 0,
    draft: true,
  })
  ids.push(doc.id)
  if (_status === 'published') {
    return payload.update({ collection: 'posts', id: doc.id, data: { _status: 'published' }, depth: 0 })
  }
  return doc
}

const nav = async (post: { id: string; publishedAt?: string | null }, canSeePrivate = false) =>
  loadAdjacentPosts({ canSeePrivate, payload, post: post as never })

describe('loadAdjacentPosts', () => {
  let a: Awaited<ReturnType<typeof make>>
  let b: Awaited<ReturnType<typeof make>>
  let c: Awaited<ReturnType<typeof make>>
  let tie1: Awaited<ReturnType<typeof make>>
  let tie2: Awaited<ReturnType<typeof make>>
  let secret: Awaited<ReturnType<typeof make>>
  let pw: Awaited<ReturnType<typeof make>>

  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    // Isolated range (year 2020) so seeded posts never interfere: a < b < tie1 < tie2 < pw < secret < c.
    a = await make('adj-a', { publishedAt: day(1) })
    b = await make('adj-b', { publishedAt: day(2) })
    tie1 = await make('adj-tie1', { publishedAt: day(3) })
    tie2 = await make('adj-tie2', { publishedAt: day(3) })
    pw = await make('adj-pw', { publishedAt: day(4), visibility: 'password', password: 'x' })
    secret = await make('adj-secret', { publishedAt: day(5), visibility: 'private' })
    c = await make('adj-c', { publishedAt: day(6) })
    // Excluded kinds around b: draft, scheduled (future), trashed.
    await make('adj-draft', { _status: 'draft', publishedAt: day(2) })
    await make('adj-future', { publishedAt: new Date(Date.now() + 86_400_000 * 365).toISOString() })
    const trashed = await make('adj-trashed', { publishedAt: day(2) })
    await payload.update({ collection: 'posts', id: trashed.id, data: { deletedAt: new Date().toISOString() } as never, depth: 0 })
  })

  afterAll(async () => {
    for (const id of ids) {
      await payload.delete({ collection: 'posts', id, trash: false } as never).catch(() => undefined)
    }
  })

  it('returns the older post as previous and the newer as next', async () => {
    const r = await nav(b)
    expect(r.previous).toEqual({ href: '/posts/adj-a', image: null, title: 'Adj adj-a' })
    expect(r.next?.href).toBe('/posts/adj-tie1')
  })

  it('has no previous for the oldest published post and no next for the newest', async () => {
    const edge = async (sort: string) =>
      (
        await payload.find({
          collection: 'posts',
          depth: 0,
          limit: 1,
          sort,
          where: {
            and: [
              { _status: { equals: 'published' } },
              { visibility: { not_equals: 'private' } },
              { publishedAt: { less_than_equal: new Date().toISOString() } },
            ],
          },
        })
      ).docs[0]
    expect((await nav(await edge('publishedAt'))).previous).toBeNull()
    expect((await nav(await edge('-publishedAt'))).next).toBeNull()
    // A post in the middle of the seeded range always has both.
    expect((await nav(c)).previous?.href).toBe('/posts/adj-pw')
  })

  it('breaks publishedAt ties by id', async () => {
    const lo = tie1.id < tie2.id ? tie1 : tie2
    const hi = lo === tie1 ? tie2 : tie1
    expect((await nav(lo)).next?.href).toBe(`/posts/${hi.slug}`)
    expect((await nav(hi)).previous?.href).toBe(`/posts/${lo.slug}`)
    expect((await nav(lo)).previous?.href).toBe('/posts/adj-b')
    expect((await nav(hi)).next?.href).toBe('/posts/adj-pw')
  })

  it('skips private posts for anonymous visitors and includes them when logged in', async () => {
    expect((await nav(c)).previous?.href).toBe('/posts/adj-pw')
    expect((await nav(c, true)).previous?.href).toBe('/posts/adj-secret')
    expect((await nav(pw)).next?.href).toBe('/posts/adj-c')
  })

  it('labels password posts "Protected: ..." without other fields', async () => {
    const r = await nav(tie2.id > tie1.id ? tie2 : tie1)
    expect(r.next).toEqual({ href: '/posts/adj-pw', image: null, title: 'Protected: Adj adj-pw' })
  })

  it("includes the neighbour's cover as a resolved medium image", async () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    )
    const media = await payload.create({
      collection: 'media',
      data: { alt: 'A cover' },
      file: { data: png, mimetype: 'image/png', name: 'adj-cover.png', size: png.length },
    })
    try {
      await payload.update({ collection: 'posts', id: a.id, data: { hero: media.id } as never, depth: 0 })
      const r = await nav(b)
      expect(r.previous?.image?.alt).toBe('A cover')
      expect(r.previous?.image?.url).toContain('adj-cover')
      expect(r.next?.image).toBeNull()
    } finally {
      await payload.update({ collection: 'posts', id: a.id, data: { hero: null } as never, depth: 0 })
      await payload.delete({ collection: 'media', id: media.id }).catch(() => undefined)
    }
  })

  it('excludes drafts, scheduled and trashed posts', async () => {
    const r = await nav(b)
    for (const slug of ['adj-draft', 'adj-future', 'adj-trashed']) {
      expect(r.previous?.href).not.toBe(`/posts/${slug}`)
      expect(r.next?.href).not.toBe(`/posts/${slug}`)
    }
    expect((await nav(c, true)).next?.href ?? '').not.toMatch(/adj-(draft|future|trashed)/)
  })

  it('returns no neighbours without a publishedAt (draft preview)', async () => {
    expect(await nav({ id: '64f0000000000000000fffff', publishedAt: null })).toEqual({ next: null, previous: null })
  })
})

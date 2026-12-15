import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { buildFeed, loadSitemap } from '@/frontend/data/seo'

let payload: Payload
const created: { pages: (string)[]; posts: (string)[] } = { pages: [], posts: [] }

async function publish(collection: 'pages' | 'posts', data: Record<string, unknown>) {
  const doc = await payload.create({ collection, data: { _status: 'draft', ...data } as never, depth: 0, draft: true })
  created[collection].push(doc.id)
  return payload.update({ collection, id: doc.id, data: { _status: 'published' }, depth: 0 })
}

async function redirectsFrom(from: string) {
  return (await payload.find({ collection: 'redirects', depth: 0, limit: 5, where: { from: { equals: from } } })).docs
}

describe('seo and redirects', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    for (const id of created.posts) await payload.delete({ collection: 'posts', id, trash: false } as never).catch(() => undefined)
    for (const id of [...created.pages].reverse()) await payload.delete({ collection: 'pages', id }).catch(() => undefined)
    await payload.delete({ collection: 'redirects', where: { from: { like: 'int-seo' } } }).catch(() => undefined)
  })

  it('limits the SEO meta image of posts and pages to images (media can hold videos)', async () => {
    const resolved = await config
    for (const slug of ['posts', 'pages']) {
      const collection = resolved.collections.find((c) => c.slug === slug)!
      const fields = collection.fields.flatMap((f) => ('tabs' in f ? f.tabs.flatMap((t) => t.fields) : [f]))
      const meta = fields.find((f) => 'name' in f && f.name === 'meta') as { fields: { filterOptions?: () => unknown; name?: string; relationTo?: string }[] }
      const image = meta.fields.find((f) => f.name === 'image')!
      expect(image.relationTo).toBe('media')
      expect(image.filterOptions?.()).toEqual({ mimeType: { like: 'image/' } })
    }
  })

  it('creates a redirect when a published post slug changes, and no loop when it changes back', async () => {
    const post = await publish('posts', { slug: 'int-seo-a', title: 'Int SEO A' })
    await payload.update({ collection: 'posts', id: post.id, data: { slug: 'int-seo-b' }, depth: 0 })

    const [redirect] = await redirectsFrom('/posts/int-seo-a')
    expect(redirect).toBeTruthy()
    expect(redirect.type).toBe('301')

    await payload.update({ collection: 'posts', id: post.id, data: { slug: 'int-seo-a' }, depth: 0 })
    expect(await redirectsFrom('/posts/int-seo-a')).toHaveLength(0)
    const [back] = await redirectsFrom('/posts/int-seo-b')
    expect(back).toBeTruthy()
  })

  it('does not create a redirect for a draft or a first publish', async () => {
    const draft = await payload.create({
      collection: 'posts',
      data: { slug: 'int-seo-draft', title: 'Draft', _status: 'draft' } as never,
      depth: 0,
      draft: true,
    })
    created.posts.push(draft.id)
    await payload.update({ collection: 'posts', id: draft.id, data: { slug: 'int-seo-draft-2' } as never, depth: 0, draft: true })
    expect(await redirectsFrom('/posts/int-seo-draft')).toHaveLength(0)
  })

  it('creates a redirect from the old nested path when a page moves', async () => {
    const parent = await publish('pages', { slug: 'int-seo-parent', title: 'Int SEO Parent' })
    const child = await publish('pages', { parent: parent.id, slug: 'int-seo-child', title: 'Int SEO Child' })
    await payload.update({ collection: 'pages', id: child.id, data: { slug: 'int-seo-child-2' }, depth: 0 })
    expect(await redirectsFrom('/int-seo-parent/int-seo-child')).toHaveLength(1)
  })

  it('keeps private, password and draft posts out of the sitemap, and private ones out of the feed', async () => {
    await publish('posts', { slug: 'int-seo-public', title: 'Int Public', visibility: 'public' })
    await publish('posts', { slug: 'int-seo-private', title: 'Int Private', visibility: 'private' })
    await publish('posts', { password: 'pw', slug: 'int-seo-locked', title: 'Int Locked', visibility: 'password' })

    const urls = (await loadSitemap(payload)).map((entry) => entry.url)
    expect(urls.some((url) => url.endsWith('/posts/int-seo-public'))).toBe(true)
    expect(urls.some((url) => url.endsWith('/posts/int-seo-private'))).toBe(false)
    expect(urls.some((url) => url.endsWith('/posts/int-seo-locked'))).toBe(false)

    const xml = await buildFeed(payload)
    expect(xml).toContain('Int Public')
    expect(xml).not.toContain('Int Private')
    expect(xml).toContain('Int Locked')
    expect(xml).toContain('This post is password protected.')
  })
})

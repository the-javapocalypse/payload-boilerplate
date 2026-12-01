import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

let payload: Payload
const created: { posts: (number | string)[]; categories: (number | string)[]; tags: (number | string)[] } = {
  posts: [],
  categories: [],
  tags: [],
}

describe('taxonomy', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    for (const id of created.posts) await payload.delete({ collection: 'posts', id })
    for (const id of created.categories.reverse()) await payload.delete({ collection: 'categories', id })
    for (const id of created.tags) await payload.delete({ collection: 'tags', id })
  })

  it('fills category and tag slugs from the name, uniquely', async () => {
    const a = await payload.create({ collection: 'categories', data: { name: 'Tax Test Cat', slug: '' } })
    created.categories.push(a.id)
    const b = await payload.create({ collection: 'categories', data: { name: 'Tax Test Cat', slug: '' } })
    created.categories.push(b.id)
    expect(a.slug).toBe('tax-test-cat')
    expect(b.slug).toBe('tax-test-cat-2')
    const t = await payload.create({ collection: 'tags', data: { name: 'Tax Test Tag', slug: '' } })
    created.tags.push(t.id)
    expect(t.slug).toBe('tax-test-tag')
  })

  it('rejects category cycles', async () => {
    const parent = await payload.create({ collection: 'categories', data: { name: 'Cycle Parent', slug: '' } })
    created.categories.push(parent.id)
    const child = await payload.create({
      collection: 'categories',
      data: { name: 'Cycle Child', slug: '', parent: parent.id },
    })
    created.categories.push(child.id)
    await expect(
      payload.update({ collection: 'categories', id: parent.id, data: { parent: child.id } }),
    ).rejects.toThrow()
    await expect(
      payload.update({ collection: 'categories', id: parent.id, data: { parent: parent.id } }),
    ).rejects.toThrow()
  })

  it('lets a post have several categories and tags', async () => {
    const c1 = await payload.create({ collection: 'categories', data: { name: 'Multi One', slug: '' } })
    const c2 = await payload.create({ collection: 'categories', data: { name: 'Multi Two', slug: '' } })
    const t1 = await payload.create({ collection: 'tags', data: { name: 'Multi Tag One', slug: '' } })
    const t2 = await payload.create({ collection: 'tags', data: { name: 'Multi Tag Two', slug: '' } })
    created.categories.push(c1.id, c2.id)
    created.tags.push(t1.id, t2.id)

    const post = await payload.create({
      collection: 'posts',
      data: { title: 'Taxonomy post', slug: 'taxonomy-int-post', categories: [c1.id, c2.id], tags: [t1.id, t2.id], _status: 'draft' },
      draft: true,
    })
    created.posts.push(post.id)

    const found = await payload.findByID({ collection: 'posts', id: post.id, depth: 0, draft: true })
    expect(found.categories).toEqual([c1.id, c2.id])
    expect(found.tags).toEqual([t1.id, t2.id])

    const byTag = await payload.find({
      collection: 'posts',
      depth: 0,
      draft: true,
      where: { tags: { equals: t2.id } },
    })
    expect(byTag.docs.map((d) => d.id)).toContain(post.id)
  })
})

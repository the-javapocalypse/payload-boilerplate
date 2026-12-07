import { getPayload, Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { findCategoryTree, searchContent, taxonomyWhere } from '@/frontend/data/archives'
import { queryPosts } from '@/frontend/data/posts'
import { parseDateArchive } from '@/utilities/archives'

let payload: Payload
const created = {
  categories: [] as (number | string)[],
  pages: [] as (number | string)[],
  posts: [] as (number | string)[],
  users: [] as (number | string)[],
}
const TOKEN = 'zxqarchtoken'

async function publish(data: Record<string, unknown>) {
  const doc = await payload.create({
    collection: 'posts',
    data: { _status: 'draft', ...data } as never,
    depth: 0,
    draft: true,
  })
  created.posts.push(doc.id)
  return payload.update({ collection: 'posts', id: doc.id, data: { _status: 'published' }, depth: 0 })
}

describe('archive queries', () => {
  let parent: { id: number; slug: string }
  let child: { id: number }
  let author: { id: number }
  let inParent: { id: number }
  let inChild: { id: number }
  let privatePost: { id: number }

  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const mk = async (name: string, parentId?: number) => {
      const doc = await payload.create({
        collection: 'categories',
        data: { name, slug: '', ...(parentId ? { parent: parentId } : {}) },
      })
      created.categories.push(doc.id)
      return doc
    }
    parent = await mk('Arch Parent')
    child = await mk('Arch Child', parent.id)
    const user = await payload.create({
      collection: 'users',
      data: { email: 'arch-author@example.test', password: 'pw-arch-1', role: 'author', displayName: 'Arch Author' },
    })
    created.users.push(user.id)
    author = user

    inParent = await publish({
      title: `Parent post ${TOKEN}`,
      slug: 'arch-parent-post',
      categories: [parent.id],
      author: author.id,
      publishedAt: '1999-03-31T23:00:00.000Z',
    })
    inChild = await publish({
      title: 'Child post',
      slug: 'arch-child-post',
      categories: [child.id],
      author: author.id,
      excerpt: `About ${TOKEN} things`,
      publishedAt: '1999-04-01T00:00:00.000Z',
    })
    privatePost = await publish({
      title: `Private ${TOKEN}`,
      slug: 'arch-private-post',
      categories: [parent.id],
      visibility: 'private',
      publishedAt: '1999-04-02T00:00:00.000Z',
    })
    await publish({
      title: `Protected ${TOKEN}`,
      slug: 'arch-protected-post',
      visibility: 'password',
      password: 'secret',
      excerpt: `hidden ${TOKEN}`,
      publishedAt: '1999-04-03T00:00:00.000Z',
    })
    const page = await payload.create({
      collection: 'pages',
      data: { title: `Arch page ${TOKEN}`, slug: 'arch-page', _status: 'published' } as never,
      depth: 0,
    })
    created.pages.push(page.id)
  })

  afterAll(async () => {
    for (const id of created.posts) {
      await payload.delete({ collection: 'posts', id, trash: false } as never).catch(() => undefined)
    }
    for (const id of created.pages) await payload.delete({ collection: 'pages', id }).catch(() => undefined)
    for (const id of created.categories.reverse()) {
      await payload.delete({ collection: 'categories', id }).catch(() => undefined)
    }
    for (const id of created.users) await payload.delete({ collection: 'users', id }).catch(() => undefined)
  })

  it('category archives include posts of child categories', async () => {
    const tree = await findCategoryTree(payload, parent.slug)
    expect(tree?.ids.sort()).toEqual([parent.id, child.id].sort())
    const result = await queryPosts({ payload, where: taxonomyWhere.category(tree!.ids) })
    expect(result.docs.map((d) => d.id).sort()).toEqual([inParent.id, inChild.id].sort())

    const childOnly = await queryPosts({ payload, where: taxonomyWhere.category([child.id]) })
    expect(childOnly.docs.map((d) => d.id)).toEqual([inChild.id])
  })

  it('hides private posts from anonymous visitors but not from a logged-in user', async () => {
    const where = taxonomyWhere.category([parent.id])
    const anon = await queryPosts({ payload, where })
    expect(anon.docs.map((d) => d.id)).not.toContain(privatePost.id)
    const authed = await queryPosts({ payload, user: { id: author.id }, where })
    expect(authed.docs.map((d) => d.id)).toContain(privatePost.id)
  })

  it('filters by author and paginates', async () => {
    const where = taxonomyWhere.author(author.id)
    const all = await queryPosts({ payload, where })
    expect(all.totalDocs).toBe(2)
    const first = await queryPosts({ limit: 1, page: 1, payload, where })
    const second = await queryPosts({ limit: 1, page: 2, payload, where })
    expect(first.totalPages).toBe(2)
    expect(first.docs[0].id).not.toBe(second.docs[0].id)
    // Newest first.
    expect(first.docs[0].id).toBe(inChild.id)
  })

  it('date archives use UTC month ranges', async () => {
    const march = parseDateArchive('1999', '03')!
    const april = parseDateArchive('1999', '04')!
    const inMarch = await queryPosts({ payload, where: taxonomyWhere.date(march.start, march.end) })
    expect(inMarch.docs.map((d) => d.id)).toEqual([inParent.id])
    const inApril = await queryPosts({ payload, where: taxonomyWhere.date(april.start, april.end) })
    expect(inApril.docs.map((d) => d.id)).toContain(inChild.id)
    expect(inApril.docs.map((d) => d.id)).not.toContain(inParent.id)
    expect(inApril.docs.map((d) => d.id)).not.toContain(privatePost.id)
  })

  it('search covers posts and pages, hides private posts and masks protected excerpts', async () => {
    const result = await searchContent({ limit: 20, payload, query: TOKEN.toUpperCase() })
    const titles = result.results.map((r) => r.title)
    expect(titles).toContain(`Parent post ${TOKEN}`) // title match
    expect(titles).toContain('Child post') // excerpt match
    expect(titles).toContain(`Arch page ${TOKEN}`) // a page
    expect(titles).not.toContain(`Private ${TOKEN}`)
    const protectedHit = result.results.find((r) => r.title === `Protected ${TOKEN}`)
    expect(protectedHit?.protected).toBe(true)
    expect(protectedHit?.excerpt).toBeNull()
    expect(result.results.find((r) => r.type === 'page')?.href).toBe('/arch-page')

    const authed = await searchContent({ limit: 20, payload, query: TOKEN, user: { id: author.id } })
    expect(authed.results.map((r) => r.title)).toContain(`Private ${TOKEN}`)
  })

  it('search requires every term and pages results', async () => {
    const both = await searchContent({ limit: 20, payload, query: `${TOKEN} child` })
    expect(both.results.map((r) => r.title)).toEqual(['Child post'])
    const paged = await searchContent({ limit: 2, page: 2, payload, query: TOKEN })
    expect(paged.totalDocs).toBe(4)
    expect(paged.totalPages).toBe(2)
    expect(paged.results).toHaveLength(2)
    expect((await searchContent({ limit: 2, payload, query: '   ' })).results).toEqual([])
  })
})

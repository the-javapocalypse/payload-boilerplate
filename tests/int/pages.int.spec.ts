import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

let payload: Payload
const created: { pages: (number | string)[]; users: (number | string)[] } = { pages: [], users: [] }

async function createPublished(data: { title: string; parent?: number | string; slug?: string }) {
  const draft = await payload.create({
    collection: 'pages',
    data: { ...data, _status: 'draft' } as never,
    depth: 0,
    draft: true,
  })
  created.pages.push(draft.id)
  return payload.update({ collection: 'pages', id: draft.id, data: { _status: 'published' }, depth: 0 })
}

describe('pages', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    // Children first, then parents.
    for (const id of [...created.pages].reverse()) {
      await payload.delete({ collection: 'pages', id }).catch(() => undefined)
    }
    for (const id of created.users) await payload.delete({ collection: 'users', id })
  })

  it('fills the slug from the title and builds nested paths', async () => {
    const parent = await createPublished({ title: 'Int Parent' })
    expect(parent.slug).toBe('int-parent')
    expect(parent.breadcrumbs?.at(-1)?.url).toBe('/int-parent')

    const child = await createPublished({ title: 'Int Child', parent: parent.id })
    expect(child.slug).toBe('int-child')
    expect(child.breadcrumbs?.map((crumb) => crumb.url)).toEqual(['/int-parent', '/int-parent/int-child'])
    expect(child.breadcrumbs?.at(-1)?.url).toBe('/int-parent/int-child')
  })

  it('never overwrites an existing slug and de-duplicates generated ones', async () => {
    const first = await payload.create({
      collection: 'pages',
      data: { title: 'Int Dup', slug: 'int-custom', _status: 'draft' },
      draft: true,
      depth: 0,
    })
    created.pages.push(first.id)
    expect(first.slug).toBe('int-custom')

    const second = await payload.create({
      collection: 'pages',
      data: { title: 'Int Custom', _status: 'draft' },
      draft: true,
      depth: 0,
    })
    created.pages.push(second.id)
    expect(second.slug).toBe('int-custom-2')
  })

  it('rejects reserved top-level slugs but allows them under a parent', async () => {
    // Drafts skip validation (as for every Payload draft); publishing enforces it.
    const reserved = await payload.create({
      collection: 'pages',
      data: { title: 'Admin', slug: 'admin', _status: 'draft' },
      draft: true,
      depth: 0,
    })
    created.pages.push(reserved.id)
    await expect(
      payload.update({ collection: 'pages', id: reserved.id, data: { _status: 'published' } }),
    ).rejects.toThrow()

    const parent = await createPublished({ title: 'Int Reserved Parent' })
    const child = await createPublished({ title: 'Posts', slug: 'posts', parent: parent.id })
    expect(child.breadcrumbs?.at(-1)?.url).toBe('/int-reserved-parent/posts')
  })

  it('hides drafts from anonymous reads', async () => {
    const draft = await payload.create({
      collection: 'pages',
      data: { title: 'Int Hidden', _status: 'draft' },
      draft: true,
      depth: 0,
    })
    created.pages.push(draft.id)
    const anonymous = await payload.find({
      collection: 'pages',
      overrideAccess: false,
      where: { slug: { equals: 'int-hidden' } },
    })
    expect(anonymous.docs).toHaveLength(0)
  })

  it('stops contributors publishing a page but lets them save drafts', async () => {
    // The first user on a database becomes an administrator, so make sure one exists first.
    const filler = await payload.create({
      collection: 'users',
      data: { email: 'pages-filler@example.test', password: 'pw-pages-test-1', role: 'author' },
    })
    created.users.push(filler.id)
    const contributor = await payload.create({
      collection: 'users',
      data: { email: 'pages-contrib@example.test', password: 'pw-pages-test-1', role: 'contributor' },
    })
    created.users.push(contributor.id)
    const user = { ...contributor, collection: 'users' as const }

    const draft = await payload.create({
      collection: 'pages',
      data: { title: 'Int Contrib Page', _status: 'draft' },
      draft: true,
      depth: 0,
      overrideAccess: false,
      user,
    })
    created.pages.push(draft.id)
    expect(draft.author).toBe(contributor.id)

    await expect(
      payload.update({
        collection: 'pages',
        id: draft.id,
        data: { _status: 'published' },
        overrideAccess: false,
        user,
      }),
    ).rejects.toThrow(/cannot publish/)
  })
})

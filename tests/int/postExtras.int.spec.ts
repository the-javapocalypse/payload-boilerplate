import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

let payload: Payload
const created: { posts: (number | string)[]; pages: (number | string)[]; users: (number | string)[] } = {
  posts: [],
  pages: [],
  users: [],
}

async function publishedPost(data: Record<string, unknown>) {
  const doc = await payload.create({
    collection: 'posts',
    data: { _status: 'draft', ...data } as never,
    depth: 0,
    draft: true,
  })
  created.posts.push(doc.id)
  return payload.update({ collection: 'posts', id: doc.id, data: { _status: 'published' }, depth: 0 })
}

describe('post extras', () => {
  let user: Record<string, unknown>

  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const u = await payload.create({
      collection: 'users',
      data: { email: 'extras-admin@example.test', password: 'pw-extras-1', role: 'administrator' },
    })
    created.users.push(u.id)
    user = { ...u, collection: 'users' }
  })

  afterAll(async () => {
    for (const id of created.posts) {
      await payload.delete({ collection: 'posts', id, trash: false } as never).catch(() => undefined)
    }
    for (const id of created.pages) {
      await payload.delete({ collection: 'pages', id }).catch(() => undefined)
    }
    for (const id of created.users) await payload.delete({ collection: 'users', id })
  })

  it('hides private posts from anonymous reads but not from logged-in users', async () => {
    const priv = await publishedPost({ title: 'Extras private', slug: 'extras-private', visibility: 'private' })
    const pub = await publishedPost({ title: 'Extras public', slug: 'extras-public' })

    const anon = await payload.find({
      collection: 'posts',
      depth: 0,
      overrideAccess: false,
      where: { slug: { in: ['extras-private', 'extras-public'] } },
    })
    expect(anon.docs.map((d) => d.id)).toEqual([pub.id])

    const authed = await payload.find({
      collection: 'posts',
      depth: 0,
      overrideAccess: false,
      user: user as never,
      where: { slug: { in: ['extras-private', 'extras-public'] } },
    })
    expect(authed.docs.map((d) => d.id).sort()).toEqual([priv.id, pub.id].sort())
  })

  it('never returns the password to anonymous readers', async () => {
    const post = await publishedPost({
      title: 'Extras password',
      slug: 'extras-password',
      visibility: 'password',
      password: 's3cret',
    })
    const anon = await payload.findByID({ collection: 'posts', id: post.id, depth: 0, overrideAccess: false })
    expect(anon.visibility).toBe('password')
    expect(anon.password).toBeUndefined()

    const authed = await payload.findByID({
      collection: 'posts',
      id: post.id,
      depth: 0,
      overrideAccess: false,
      user: user as never,
    })
    expect(authed.password).toBe('s3cret')
  })

  it('excludes trashed posts and pages from public finds, and a trashed post keeps its slug', async () => {
    const post = await publishedPost({ title: 'Extras trash', slug: 'extras-trash' })
    await payload.update({ collection: 'posts', id: post.id, data: { deletedAt: new Date().toISOString() }, depth: 0 })

    const visible = await payload.find({
      collection: 'posts',
      depth: 0,
      overrideAccess: false,
      where: { slug: { equals: 'extras-trash' } },
    })
    expect(visible.docs).toHaveLength(0)

    const inTrash = await payload.find({
      collection: 'posts',
      depth: 0,
      trash: true,
      where: { slug: { equals: 'extras-trash' } },
    })
    expect(inTrash.docs).toHaveLength(1)

    // Slug fill treats the trashed post's slug as taken.
    const again = await payload.create({
      collection: 'posts',
      data: { title: 'Extras trash', slug: '', _status: 'draft' } as never,
      draft: true,
      depth: 0,
    })
    created.posts.push(again.id)
    expect(again.slug).toBe('extras-trash-2')

    const page = await payload.create({
      collection: 'pages',
      data: { title: 'Extras trash page', _status: 'draft' } as never,
      draft: true,
      depth: 0,
    })
    created.pages.push(page.id)
    await payload.update({ collection: 'pages', id: page.id, data: { deletedAt: new Date().toISOString() }, depth: 0, draft: true })
    const pages = await payload.find({ collection: 'pages', depth: 0, draft: true, where: { id: { equals: page.id } } })
    expect(pages.docs).toHaveLength(0)
  })

  it('runs a scheduled publish job and publishes the post (posts and pages)', async () => {
    const tasks = (payload.config.jobs.tasks ?? []).map((t) => t.slug)
    expect(tasks).toContain('schedulePublish')

    const post = await payload.create({
      collection: 'posts',
      data: { title: 'Extras scheduled', slug: 'extras-scheduled', _status: 'draft' } as never,
      draft: true,
      depth: 0,
    })
    created.posts.push(post.id)

    // A job in the future must not run yet.
    const future = await payload.jobs.queue({
      task: 'schedulePublish',
      input: { type: 'publish', doc: { relationTo: 'posts', value: String(post.id) } },
      waitUntil: new Date(Date.now() + 60 * 60 * 1000),
    } as never)
    await payload.jobs.run()
    expect((await payload.findByID({ collection: 'posts', id: post.id, draft: true, depth: 0 }))._status).toBe('draft')
    await payload.delete({ collection: 'payload-jobs', id: future.id })

    const job = await payload.jobs.queue({
      task: 'schedulePublish',
      input: { type: 'publish', doc: { relationTo: 'posts', value: String(post.id) } },
      waitUntil: new Date(Date.now() - 1000),
    } as never)
    expect(job.id).toBeTruthy()
    await payload.jobs.run()
    const after = await payload.findByID({ collection: 'posts', id: post.id, depth: 0 })
    expect(after._status).toBe('published')

    const page = await payload.create({
      collection: 'pages',
      data: { title: 'Extras scheduled page', _status: 'draft' } as never,
      draft: true,
      depth: 0,
    })
    created.pages.push(page.id)
    await payload.jobs.queue({
      task: 'schedulePublish',
      input: { type: 'publish', doc: { relationTo: 'pages', value: String(page.id) } },
      waitUntil: new Date(Date.now() - 1000),
    } as never)
    await payload.jobs.run()
    expect((await payload.findByID({ collection: 'pages', id: page.id, depth: 0 }))._status).toBe('published')
  })
})

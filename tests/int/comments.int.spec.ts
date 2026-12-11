import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { submitComment, type CommentInput } from '@/frontend/comments/submit'
import { loadComments } from '@/frontend/data/comments'
import { signCommentToken } from '@/utilities/comments'

let payload: Payload
const created = { comments: [] as string[], posts: [] as string[], users: [] as string[] }
let ipCounter = 0
const freshIp = () => `198.51.100.${(ipCounter += 1)}`

async function publishedPost(data: Record<string, unknown> = {}) {
  const doc = await payload.create({
    collection: 'posts',
    data: { _status: 'draft', title: 'Comment target', ...data } as never,
    depth: 0,
    draft: true,
  })
  created.posts.push(doc.id)
  return payload.update({
    collection: 'posts',
    id: doc.id,
    data: { _status: 'published', publishedAt: new Date().toISOString() },
    depth: 0,
  })
}

const NOW = Date.now()
function input(postId: string, extra: Partial<CommentInput> = {}): CommentInput {
  return {
    body: 'A perfectly nice comment.',
    email: 'reader@example.test',
    name: 'Reader',
    postId,
    token: signCommentToken(postId, NOW - 10_000),
    ...extra,
  }
}

async function submit(postId: string, extra: Partial<CommentInput> = {}, ip = freshIp()) {
  const result = await submitComment(payload, input(postId, extra), { ip, now: NOW })
  return result
}

async function setSettings(data: Record<string, unknown>) {
  await payload.updateGlobal({ slug: 'site-settings', data: data as never })
}

describe('comments', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    // The first user of a fresh database becomes an administrator; make sure one exists.
    const u = await payload.create({
      collection: 'users',
      data: { email: 'comments-admin@example.test', password: 'pw-comments-1', role: 'administrator' },
    })
    created.users.push(u.id)
  })

  afterAll(async () => {
    await setSettings({
      commentBlocklistKeywords: '',
      commentModerationKeywords: '',
      commentsCloseAfterDays: 0,
      commentsEnabled: true,
      commentsRequireApproval: true,
      commentsThreadDepth: 3,
    })
    for (const id of created.posts) {
      await payload.delete({ collection: 'posts', id, trash: false } as never).catch(() => undefined)
    }
    for (const id of created.users) await payload.delete({ collection: 'users', id }).catch(() => undefined)
  })

  it('holds a new comment as pending and hides it from the public', async () => {
    await setSettings({ commentsEnabled: true, commentsRequireApproval: true })
    const post = await publishedPost()
    const result = await submit(post.id)
    expect(result).toMatchObject({ ok: true, outcome: 'pending' })
    expect(result.message).toMatch(/awaiting moderation/i)

    const anonymous = await payload.find({ collection: 'comments', overrideAccess: false, where: { post: { equals: post.id } } })
    expect(anonymous.docs).toHaveLength(0)
    const all = await payload.find({ collection: 'comments', overrideAccess: true, where: { post: { equals: post.id } } })
    expect(all.docs[0]).toMatchObject({ status: 'pending', authorName: 'Reader' })
    expect(all.docs[0].ipHash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('approves straight away when approval is off, and anonymous reads omit private fields', async () => {
    await setSettings({ commentsRequireApproval: false })
    const post = await publishedPost()
    expect(await submit(post.id)).toMatchObject({ ok: true, outcome: 'approved' })
    const anonymous = await payload.find({ collection: 'comments', overrideAccess: false, where: { post: { equals: post.id } } })
    expect(anonymous.docs).toHaveLength(1)
    const doc = anonymous.docs[0] as unknown as Record<string, unknown>
    expect(doc.authorEmail).toBeUndefined()
    expect(doc.ipHash).toBeUndefined()
    expect(doc.userAgent).toBeUndefined()
    expect(doc.user).toBeUndefined()
    await setSettings({ commentsRequireApproval: true })
  })

  it('anonymous cannot create or moderate through the REST-level access', async () => {
    const post = await publishedPost()
    await expect(
      payload.create({
        collection: 'comments',
        data: { authorName: 'x', body: 'y', post: post.id, status: 'approved' },
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('marks blocklist keywords as spam and moderation keywords as pending', async () => {
    await setSettings({ commentBlocklistKeywords: 'casino', commentModerationKeywords: 'maybe', commentsRequireApproval: false })
    const post = await publishedPost()
    expect(await submit(post.id, { body: 'Visit my CASINO' })).toMatchObject({ ok: true, outcome: 'spam' })
    expect(await submit(post.id, { body: 'maybe this is fine' })).toMatchObject({ ok: true, outcome: 'pending' })
    expect(await submit(post.id, { body: 'plain and fine' })).toMatchObject({ ok: true, outcome: 'approved' })
    await setSettings({ commentBlocklistKeywords: '', commentModerationKeywords: '', commentsRequireApproval: true })
  })

  it('rate limits per IP hash (5 per 10 minutes)', async () => {
    const post = await publishedPost()
    const ip = freshIp()
    for (let i = 0; i < 5; i += 1) expect((await submit(post.id, {}, ip)).ok).toBe(true)
    const sixth = await submit(post.id, {}, ip)
    expect(sixth.ok).toBe(false)
    expect(sixth.message).toMatch(/too fast/i)
    // Another address is unaffected.
    expect((await submit(post.id)).ok).toBe(true)
  })

  it('drops honeypot submissions silently', async () => {
    const post = await publishedPost()
    const result = await submit(post.id, { honeypot: 'http://spam.test' })
    expect(result).toMatchObject({ ok: true, outcome: 'dropped' })
    const count = await payload.count({ collection: 'comments', where: { post: { equals: post.id } } })
    expect(count.totalDocs).toBe(0)
  })

  it('rejects a form submitted too fast or with a bad token', async () => {
    const post = await publishedPost()
    const fast = await submit(post.id, { token: signCommentToken(post.id, NOW - 500) })
    expect(fast.ok).toBe(false)
    const forged = await submit(post.id, { token: 'abc.def' })
    expect(forged.ok).toBe(false)
    const otherPost = await submit(post.id, { token: signCommentToken(post.id + 999, NOW - 10_000) })
    expect(otherPost.ok).toBe(false)
  })

  it('validates fields', async () => {
    const post = await publishedPost()
    const noName = await submit(post.id, { name: '' })
    expect(noName.errors?.name).toBeTruthy()
    const badEmail = await submit(post.id, { email: 'not-an-email' })
    expect(badEmail.errors?.email).toBeTruthy()
    const empty = await submit(post.id, { body: '   ' })
    expect(empty.errors?.body).toBeTruthy()
    const long = await submit(post.id, { body: 'x'.repeat(5001) })
    expect(long.errors?.body).toBeTruthy()
    const badUrl = await submit(post.id, { url: 'javascript:alert(1)' })
    expect(badUrl.errors?.url).toBeTruthy()
  })

  it('refuses comments when disabled globally, per post, on drafts, private and closed posts', async () => {
    const off = await publishedPost({ allowComments: false })
    expect((await submit(off.id)).ok).toBe(false)

    const draft = await payload.create({
      collection: 'posts',
      data: { _status: 'draft', title: 'Draft target' } as never,
      depth: 0,
      draft: true,
    })
    created.posts.push(draft.id)
    expect((await submit(draft.id)).ok).toBe(false)

    const priv = await publishedPost({ visibility: 'private' })
    expect((await submit(priv.id)).ok).toBe(false)
    const locked = await publishedPost({ password: 'pw', visibility: 'password' })
    expect((await submit(locked.id)).ok).toBe(false)
    const unlocked = await submitComment(payload, input(locked.id), { ip: freshIp(), now: NOW, postUnlocked: true })
    expect(unlocked.ok).toBe(true)

    const normal = await publishedPost()
    await setSettings({ commentsEnabled: false })
    expect((await submit(normal.id)).ok).toBe(false)
    await setSettings({ commentsEnabled: true, commentsCloseAfterDays: 1 })
    const result = await submitComment(payload, input(normal.id), { ip: freshIp(), now: NOW + 3 * 24 * 3600 * 1000 })
    expect(result.ok).toBe(false)
    await setSettings({ commentsCloseAfterDays: 0 })
  })

  it('threads replies, enforcing same post and the depth limit', async () => {
    await setSettings({ commentsRequireApproval: false, commentsThreadDepth: 2 })
    const post = await publishedPost()
    const other = await publishedPost()
    await submit(post.id, { body: 'top' })
    const top = (await payload.find({ collection: 'comments', overrideAccess: true, where: { post: { equals: post.id } } })).docs[0]

    expect((await submit(post.id, { body: 'reply', parentId: top.id })).ok).toBe(true)
    const reply = (await payload.find({ collection: 'comments', overrideAccess: true, where: { parent: { equals: top.id } } })).docs[0]
    expect(reply).toBeTruthy()

    // Depth 2 is the limit, so replying to a reply is refused.
    const tooDeep = await submit(post.id, { body: 'deeper', parentId: reply.id })
    expect(tooDeep.ok).toBe(false)
    // A parent from another post is refused.
    const cross = await submit(other.id, { body: 'cross', parentId: top.id })
    expect(cross.ok).toBe(false)

    const data = await loadComments({ payload, post, settings: await payload.findGlobal({ slug: 'site-settings' }) })
    expect(data?.count).toBe(2)
    expect(data?.threads).toHaveLength(1)
    expect(data?.threads[0].children).toHaveLength(1)
    expect(JSON.stringify(data)).not.toContain('reader@example.test')
    await setSettings({ commentsRequireApproval: true, commentsThreadDepth: 3 })
  })

  it('loadComments returns null when comments are off for the post', async () => {
    const post = await publishedPost({ allowComments: false })
    const settings = await payload.findGlobal({ slug: 'site-settings' })
    expect(await loadComments({ payload, post, settings })).toBeNull()
  })

  it('lets admins moderate and stops contributors', async () => {
    const post = await publishedPost()
    await submit(post.id)
    const comment = (await payload.find({ collection: 'comments', overrideAccess: true, where: { post: { equals: post.id } } })).docs[0]
    const admin = await payload.find({ collection: 'users', where: { email: { equals: 'comments-admin@example.test' } } })
    const approved = await payload.update({
      collection: 'comments',
      data: { status: 'approved' },
      id: comment.id,
      overrideAccess: false,
      user: { ...admin.docs[0], collection: 'users' },
    })
    expect(approved.status).toBe('approved')

    const contributor = await payload.create({
      collection: 'users',
      data: { email: 'comments-contrib@example.test', password: 'pw-comments-1', role: 'contributor' },
    })
    created.users.push(contributor.id)
    await expect(
      payload.update({
        collection: 'comments',
        data: { status: 'spam' },
        id: comment.id,
        overrideAccess: false,
        user: { ...contributor, collection: 'users' },
      }),
    ).rejects.toThrow()
  })

  it('lets a post author moderate comments on their own posts only', async () => {
    const mk = async (email: string) => {
      const u = await payload.create({ collection: 'users', data: { email, password: 'pw-comments-1', role: 'author' } })
      created.users.push(u.id)
      return { ...u, collection: 'users' as const }
    }
    const owner = await mk('comments-owner@example.test')
    const stranger = await mk('comments-stranger@example.test')
    const post = await publishedPost({ author: owner.id })
    const elsewhere = await publishedPost({ author: stranger.id })
    await submit(post.id)
    await submit(elsewhere.id)
    const mine = (await payload.find({ collection: 'comments', overrideAccess: true, where: { post: { equals: post.id } } })).docs[0]
    const theirs = (await payload.find({ collection: 'comments', overrideAccess: true, where: { post: { equals: elsewhere.id } } })).docs[0]

    const seen = await payload.find({ collection: 'comments', overrideAccess: false, user: owner, where: { status: { equals: 'pending' } } })
    expect(seen.docs.map((d) => d.id)).toContain(mine.id)
    expect(seen.docs.map((d) => d.id)).not.toContain(theirs.id)

    const ok = await payload.update({ collection: 'comments', data: { status: 'approved' }, id: mine.id, overrideAccess: false, user: owner })
    expect(ok.status).toBe('approved')
    await expect(
      payload.update({ collection: 'comments', data: { status: 'approved' }, id: theirs.id, overrideAccess: false, user: owner }),
    ).rejects.toThrow()
  })

  it('deleting a post removes its comments', async () => {
    const post = await publishedPost()
    await submit(post.id)
    await payload.delete({ collection: 'posts', id: post.id, trash: false } as never)
    const left = await payload.count({ collection: 'comments', overrideAccess: true, where: { post: { equals: post.id } } })
    expect(left.totalDocs).toBe(0)
  })
})

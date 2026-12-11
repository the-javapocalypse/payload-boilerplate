import { describe, expect, it, vi } from 'vitest'

import { submitComment } from '@/frontend/comments/submit'
import { signCommentToken } from '@/utilities/comments'

import { patchSettings } from '../helpers/frontend'
import { getTestPayload, setupSeed } from '../helpers/payload'

const seed = setupSeed()
const NOW = Date.now()
let ip = 0

const input = (postId: string, extra: Record<string, unknown> = {}) => ({
  body: 'A reply',
  email: 'reader@example.test',
  name: 'Reader',
  postId,
  token: signCommentToken(postId, NOW - 10_000),
  ...extra,
})

describe('submitComment reply lookups degrade safely', () => {
  it('a reply to a parent that cannot be loaded is refused', async () => {
    const post = await seed.post({ publishedAt: new Date().toISOString() })
    const payload = await getTestPayload()
    const result = await submitComment(payload, input(post.id, { parentId: '64f0000000000000000fffff' }), { ip: `198.51.100.${(ip += 1)}`, now: NOW })
    expect(result).toMatchObject({ message: 'The comment you are replying to is no longer available.', ok: false })
  })

  it('an ancestor that cannot be loaded does not break the reply (depth check uses what is known)', async () => {
    const restore = await patchSettings({ commentsEnabled: true, commentsRequireApproval: false, commentsThreadDepth: 5, commentsCloseAfterDays: 0 })
    try {
      const payload = await getTestPayload()
      const post = await seed.post({ publishedAt: new Date().toISOString() })
      const mk = async (parent?: string) => {
        const doc = await payload.create({
          collection: 'comments',
          data: { authorName: 'A', body: 'b', parent, post: post.id, status: 'approved' } as never,
          overrideAccess: true,
        })
        seed.track('comments', doc.id)
        return doc
      }
      const top = await mk()
      const mid = await mk(top.id)
      const original = payload.findByID.bind(payload)
      const spy = vi.spyOn(payload, 'findByID').mockImplementation(((args: { collection: string; id: string }) =>
        args.collection === 'comments' && args.id === top.id ? Promise.reject(new Error('gone')) : original(args as never)) as never)
      try {
        const result = await submitComment(payload, input(post.id, { parentId: mid.id }), { ip: `198.51.100.${(ip += 1)}`, now: NOW })
        expect(result).toMatchObject({ ok: true, outcome: 'approved' })
      } finally {
        spy.mockRestore()
      }
      const stored = await payload.find({ collection: 'comments', depth: 0, overrideAccess: true, where: { and: [{ post: { equals: post.id } }, { body: { equals: 'A reply' } }] } })
      expect(stored.docs[0].parent).toBe(mid.id)
      seed.track('comments', stored.docs[0].id)
    } finally {
      await restore()
    }
  })
})

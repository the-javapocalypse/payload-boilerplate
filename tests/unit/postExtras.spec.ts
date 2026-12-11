import { describe, expect, it } from 'vitest'

import { postsReadAccess } from '@/access'
import { mediaImage } from '@/utilities/mediaSize'
import {
  passwordMatches,
  postUnlockCookieName,
  signPostUnlock,
  verifyPostUnlock,
} from '@/utilities/postPassword'
import { stickyFirst } from '@/utilities/stickySort'

describe('post unlock cookie', () => {
  const secret = 'unit-secret'

  it('is deterministic and verifies', () => {
    const sig = signPostUnlock(7, 'hunter2', secret)
    expect(sig).toMatch(/^[0-9a-f]{64}$/)
    expect(signPostUnlock(7, 'hunter2', secret)).toBe(sig)
    expect(verifyPostUnlock(7, 'hunter2', sig, secret)).toBe(true)
  })

  it('rejects other posts, other passwords, other secrets, junk and empty values', () => {
    const sig = signPostUnlock(7, 'hunter2', secret)
    expect(verifyPostUnlock(8, 'hunter2', sig, secret)).toBe(false)
    expect(verifyPostUnlock(7, 'changed', sig, secret)).toBe(false)
    expect(verifyPostUnlock(7, 'hunter2', sig, 'other')).toBe(false)
    expect(verifyPostUnlock(7, 'hunter2', 'nope', secret)).toBe(false)
    expect(verifyPostUnlock(7, 'hunter2', '', secret)).toBe(false)
    expect(verifyPostUnlock(7, 'hunter2', undefined, secret)).toBe(false)
    expect(verifyPostUnlock(7, '', sig, secret)).toBe(false)
  })

  it('compares passwords exactly and names cookies per post', () => {
    expect(passwordMatches('abc', 'abc')).toBe(true)
    expect(passwordMatches('abd', 'abc')).toBe(false)
    expect(passwordMatches('', '')).toBe(false)
    expect(postUnlockCookieName(3)).not.toBe(postUnlockCookieName(4))
  })
})

describe('stickyFirst', () => {
  it('puts sticky posts first, then newest first, without mutating', () => {
    const posts = [
      { id: 1, publishedAt: '2026-01-01T00:00:00Z' },
      { id: 2, publishedAt: '2026-03-01T00:00:00Z' },
      { id: 3, sticky: true, publishedAt: '2025-01-01T00:00:00Z' },
      { id: 4, sticky: true, publishedAt: '2025-06-01T00:00:00Z' },
      { id: 5, sticky: false, publishedAt: null },
    ]
    const copy = [...posts]
    expect(stickyFirst(posts).map((p) => p.id)).toEqual([4, 3, 2, 1, 5])
    expect(posts).toEqual(copy)
  })
})

describe('postsReadAccess', () => {
  const run = (user: unknown) => postsReadAccess({ req: { user } } as never)

  it('lets logged-in users read everything', () => {
    expect(run({ id: 1 })).toBe(true)
  })

  it('restricts anonymous visitors to published, non-private posts', () => {
    expect(run(null)).toEqual({
      and: [{ _status: { equals: 'published' } }, { visibility: { not_equals: 'private' } }],
    })
  })
})

describe('mediaImage', () => {
  const base = { id: 1, alt: 'a', url: '/orig.jpg', width: 2000, height: 1000 } as never

  it('falls back to the original when the size has no url', () => {
    const media = { ...(base as object), sizes: { large: { url: null, width: null, height: null } } } as never
    expect(mediaImage(media, 'large')).toEqual({ alt: 'a', height: 1000, url: '/orig.jpg', width: 2000 })
  })

  it('uses the size when present', () => {
    const media = {
      ...(base as object),
      sizes: { medium: { url: '/m.jpg', width: 768, height: 384 } },
    } as never
    expect(mediaImage(media, 'medium')).toEqual({ alt: 'a', height: 384, url: '/m.jpg', width: 768 })
  })

  it('returns null for ids and empty values', () => {
    expect(mediaImage('5')).toBeNull()
    expect(mediaImage(null)).toBeNull()
  })
})

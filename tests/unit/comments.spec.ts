import { describe, expect, it } from 'vitest'

import {
  buildCommentTree,
  commentDepth,
  commentSettings,
  commentsClosed,
  countLinks,
  hashIp,
  matchesKeywords,
  parseKeywords,
  signCommentToken,
  verifyCommentToken,
} from '@/utilities/comments'

const secret = 'unit-secret'

describe('comment form token', () => {
  const t0 = 1_700_000_000_000

  it('verifies after the minimum time and binds to the post', () => {
    const token = signCommentToken(5, t0, secret)
    expect(verifyCommentToken(5, token, { now: t0 + 4000, secret })).toMatchObject({ ok: true })
    expect(verifyCommentToken(6, token, { now: t0 + 4000, secret })).toEqual({ ok: false, reason: 'invalid' })
  })

  it('rejects too fast, expired, tampered and garbage tokens', () => {
    const token = signCommentToken(5, t0, secret)
    expect(verifyCommentToken(5, token, { now: t0 + 1000, secret })).toEqual({ ok: false, reason: 'tooFast' })
    expect(verifyCommentToken(5, token, { now: t0 + 25 * 3600 * 1000, secret })).toEqual({ ok: false, reason: 'expired' })
    expect(verifyCommentToken(5, token, { now: t0 + 4000, secret: 'other' })).toEqual({ ok: false, reason: 'invalid' })
    expect(verifyCommentToken(5, `${t0 - 10000}.${token.split('.')[1]}`, { now: t0 + 4000, secret })).toEqual({ ok: false, reason: 'invalid' })
    expect(verifyCommentToken(5, 'nope', { secret }).ok).toBe(false)
    expect(verifyCommentToken(5, undefined, { secret }).ok).toBe(false)
  })
})

describe('ip hash', () => {
  it('is salted, stable and never the raw address', () => {
    const hash = hashIp('203.0.113.9', secret)
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(hash).not.toContain('203')
    expect(hashIp('203.0.113.9', secret)).toBe(hash)
    expect(hashIp('203.0.113.9', 'other')).not.toBe(hash)
  })
})

describe('keyword rules', () => {
  it('parses one keyword per line, ignoring blanks and case', () => {
    expect(parseKeywords('Casino\r\n\n  Viagra  \n')).toEqual(['casino', 'viagra'])
  })

  it('matches substrings case-insensitively', () => {
    expect(matchesKeywords('Best CASINO bonus', 'casino\npills')).toBe(true)
    expect(matchesKeywords('Lovely post', 'casino\npills')).toBe(false)
    expect(matchesKeywords('anything', '')).toBe(false)
    expect(matchesKeywords('anything', null)).toBe(false)
  })

  it('counts links', () => {
    expect(countLinks('see http://a.test and https://b.test and www.c.test')).toBe(3)
    expect(countLinks('none here')).toBe(0)
  })
})

describe('thread depth', () => {
  const nodes = [
    { id: 1, parent: null },
    { id: 2, parent: 1 },
    { id: 3, parent: 2 },
  ]
  const byId = new Map(nodes.map((n) => [n.id, n]))

  it('counts ancestors, top level is 1', () => {
    expect(commentDepth(1, byId)).toBe(1)
    expect(commentDepth(3, byId)).toBe(3)
    expect(commentDepth(99, byId)).toBe(0)
  })

  it('survives a cycle', () => {
    const cyc = new Map([
      [1, { id: 1, parent: 2 }],
      [2, { id: 2, parent: 1 }],
    ])
    expect(commentDepth(1, cyc)).toBe(2)
  })

  it('nests a flat list and drops orphans', () => {
    const tree = buildCommentTree(
      [...nodes, { id: 4, parent: 1 }, { id: 5, parent: 42 }],
      3,
    )
    expect(tree).toHaveLength(1)
    expect(tree[0].children.map((c) => c.id)).toEqual([2, 4])
    expect(tree[0].children[0].children.map((c) => c.id)).toEqual([3])
  })

  it('flattens replies deeper than the limit under the deepest allowed level', () => {
    const tree = buildCommentTree([...nodes, { id: 4, parent: 3 }], 3)
    expect(tree[0].children[0].children.map((c) => c.id)).toEqual([3, 4])
  })
})

describe('close after days', () => {
  const now = Date.parse('2026-12-01T00:00:00Z')
  it('never closes with 0, empty or no publish date', () => {
    expect(commentsClosed({ closeAfterDays: 0, now, publishedAt: '2020-01-01T00:00:00Z' })).toBe(false)
    expect(commentsClosed({ closeAfterDays: null, now, publishedAt: '2020-01-01T00:00:00Z' })).toBe(false)
    expect(commentsClosed({ closeAfterDays: 30, now, publishedAt: null })).toBe(false)
  })
  it('closes once the post is older than the limit', () => {
    expect(commentsClosed({ closeAfterDays: 30, now, publishedAt: '2026-11-15T00:00:00Z' })).toBe(false)
    expect(commentsClosed({ closeAfterDays: 30, now, publishedAt: '2026-10-01T00:00:00Z' })).toBe(true)
  })
})

describe('commentSettings', () => {
  it('applies defaults for a settings row saved before the fields existed', () => {
    expect(commentSettings({})).toMatchObject({
      closeAfterDays: 0,
      enabled: true,
      requireApproval: true,
      requireNameEmail: true,
      threadDepth: 3,
    })
    expect(commentSettings(null).enabled).toBe(true)
    expect(commentSettings({ commentsEnabled: false, commentsRequireApproval: false, commentsThreadDepth: 2 })).toMatchObject({
      enabled: false,
      requireApproval: false,
      threadDepth: 2,
    })
  })
})

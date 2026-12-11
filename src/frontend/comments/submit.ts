import type { Payload } from 'payload'

import { rateLimitFor } from '@/frontend/antispam'
import {
  commentDepth,
  commentSettings,
  commentsClosed,
  countLinks,
  hashIp,
  matchesKeywords,
  MAX_BODY_LENGTH,
  RATE_LIMIT_WINDOW_MS,
  verifyCommentToken,
  type DepthNode,
} from '@/utilities/comments'

export type CommentInput = {
  body?: string
  email?: string
  /** Honeypot: real visitors never see or fill this. */
  honeypot?: string
  name?: string
  parentId?: number | string | null
  postId: number | string
  token?: string
  url?: string
}

export type CommentContext = {
  ip?: string | null
  now?: number
  /** True when the visitor holds a valid unlock cookie for a password-protected post. */
  postUnlocked?: boolean
  user?: { displayName?: string | null; email?: string | null; id: number | string; role?: string | null } | null
  userAgent?: string | null
}

export type CommentResult = {
  /** Field errors keyed by input name (`name`, `email`, `url`, `body`). */
  errors?: Record<string, string>
  message: string
  ok: boolean
  /** What happened to a successful submission. `dropped` = honeypot hit, nothing stored. */
  outcome?: 'approved' | 'dropped' | 'pending' | 'spam'
}

const fail = (message: string, errors?: Record<string, string>): CommentResult => ({ errors, message, ok: false })

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const AWAITING = 'Thanks. Your comment is awaiting moderation.'

const idOf = (value: unknown): number | string | null =>
  typeof value === 'number' || typeof value === 'string' ? value : null

/**
 * Validates a public comment submission and stores it. Pure of Next.js: the server action only
 * gathers the request context (IP, user agent, login, unlock cookie) and calls this. Uses
 * overrideAccess because the collection's own `create` access is for logged-in users only.
 */
export async function submitComment(
  payload: Payload,
  input: CommentInput,
  ctx: CommentContext = {},
): Promise<CommentResult> {
  const now = ctx.now ?? Date.now()
  const settings = commentSettings(await payload.findGlobal({ slug: 'site-settings', depth: 0 }))
  if (!settings.enabled) return fail('Comments are turned off on this site.')

  const post = await payload
    .findByID({ collection: 'posts', depth: 0, id: input.postId, overrideAccess: true })
    .catch(() => null)
  if (!post || post._status !== 'published') return fail('This post is not open for comments.')
  if (post.allowComments === false) return fail('Comments are turned off for this post.')
  if (post.visibility === 'private' && !ctx.user) return fail('This post is not open for comments.')
  if (post.visibility === 'password' && !ctx.user && !ctx.postUnlocked) {
    return fail('Unlock the post to comment on it.')
  }
  if (commentsClosed({ closeAfterDays: settings.closeAfterDays, now, publishedAt: post.publishedAt })) {
    return fail('Comments are closed on this post.')
  }

  // Bots fill every field. Pretend it worked and store nothing.
  if (input.honeypot && input.honeypot.trim()) {
    return { message: AWAITING, ok: true, outcome: 'dropped' }
  }

  const tokenCheck = verifyCommentToken(post.id, input.token, { now })
  if (!tokenCheck.ok) {
    return fail(
      tokenCheck.reason === 'tooFast'
        ? 'That was quick. Please wait a few seconds and send it again.'
        : 'This form has expired. Reload the page and try again.',
    )
  }

  const body = (input.body ?? '').trim()
  const url = (input.url ?? '').trim()
  const name = ctx.user ? (ctx.user.displayName || ctx.user.email?.split('@')[0] || 'Member').trim() : (input.name ?? '').trim()
  const email = ctx.user ? (ctx.user.email ?? '') : (input.email ?? '').trim()

  const errors: Record<string, string> = {}
  if (!body) errors.body = 'Write a comment first.'
  else if (body.length > MAX_BODY_LENGTH) errors.body = `Comments can be up to ${MAX_BODY_LENGTH} characters.`
  if (!ctx.user) {
    if (settings.requireNameEmail && !name) errors.name = 'Please enter your name.'
    if (settings.requireNameEmail && !email) errors.email = 'Please enter your email.'
    if (email && !EMAIL.test(email)) errors.email = 'That email address does not look right.'
  }
  if (url) {
    try {
      const parsed = new URL(url)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol')
    } catch {
      errors.url = 'Enter a full web address, like https://example.com.'
    }
  }
  if (Object.keys(errors).length) return fail('Please fix the highlighted fields.', errors)

  // Replies: the parent must be an approved comment on this same post, within the depth limit.
  let parentId: number | string | null = null
  if (input.parentId != null && input.parentId !== '') {
    const parent = await payload
      .findByID({ collection: 'comments', depth: 0, id: input.parentId, overrideAccess: true })
      .catch(() => null)
    if (!parent || idOf(parent.post) !== post.id || parent.status !== 'approved') {
      return fail('The comment you are replying to is no longer available.')
    }
    const byId = new Map<number | string, DepthNode>([[parent.id, { id: parent.id, parent: idOf(parent.parent) }]])
    let cursor = idOf(parent.parent)
    for (let step = 0; cursor != null && step < settings.threadDepth + 1 && !byId.has(cursor); step += 1) {
      const ancestor = await payload
        .findByID({ collection: 'comments', depth: 0, id: cursor, overrideAccess: true })
        .catch(() => null)
      if (!ancestor) break
      byId.set(ancestor.id, { id: ancestor.id, parent: idOf(ancestor.parent) })
      cursor = idOf(ancestor.parent)
    }
    if (commentDepth(parent.id, byId) + 1 > settings.threadDepth) {
      return fail('Replies are not allowed this deep. Reply to the main comment instead.')
    }
    parentId = parent.id
  }

  // Rate limit by salted IP hash, counted in the database so it works across processes.
  const ipHash = hashIp(ctx.ip || 'unknown')
  const recent = await payload.count({
    collection: 'comments',
    overrideAccess: true,
    where: {
      and: [
        { ipHash: { equals: ipHash } },
        { createdAt: { greater_than: new Date(now - RATE_LIMIT_WINDOW_MS).toISOString() } },
      ],
    },
  })
  if (recent.totalDocs >= rateLimitFor(ctx.ip)) {
    return fail('You are commenting too fast. Please try again in a few minutes.')
  }

  const text = [name, email, url, body].join('\n')
  const privileged = ctx.user?.role === 'administrator' || ctx.user?.role === 'editor'
  let status: 'approved' | 'pending' | 'spam'
  if (matchesKeywords(text, settings.blocklistKeywords)) status = 'spam'
  else if (matchesKeywords(text, settings.moderationKeywords) || countLinks(body) > 2) status = 'pending'
  else status = privileged || !settings.requireApproval ? 'approved' : 'pending'

  await payload.create({
    collection: 'comments',
    data: {
      authorEmail: email || undefined,
      authorName: name || 'Anonymous',
      authorUrl: url || undefined,
      body,
      ipHash,
      parent: parentId,
      post: post.id,
      status,
      user: ctx.user ? String(ctx.user.id) : undefined,
      userAgent: ctx.userAgent?.slice(0, 300) || undefined,
    },
    overrideAccess: true,
  })

  return {
    message: status === 'approved' ? 'Thanks. Your comment has been posted.' : AWAITING,
    ok: true,
    outcome: status,
  }
}

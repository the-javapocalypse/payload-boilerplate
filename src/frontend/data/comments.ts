import type { Payload } from 'payload'

import type { Post, SiteSetting } from '@/payload-types'
import {
  buildCommentTree,
  commentSettings,
  commentsClosed,
  signCommentToken,
  type ThreadedComment,
} from '@/utilities/comments'

/** A comment as the public sees it: no email, IP hash or user agent ever leaves the loader. */
export type PublicComment = {
  authorName: string
  authorUrl: string | null
  body: string
  createdAt: string
  id: string
  parent: string | null
}

export type CommentThread = ThreadedComment<PublicComment>

export type CommentsData = {
  /** Total approved comments on the post. */
  count: number
  /** Whether the form should be shown. */
  open: boolean
  /** Why it is closed, for the visitor. Null while open. */
  closedMessage: string | null
  settings: { requireNameEmail: boolean; threadDepth: number }
  /** Signed render-time token for the form (bot time-on-page check). */
  token: string
  threads: CommentThread[]
}

const parentId = (value: unknown): string | null =>
  typeof value === 'string' ? value : value && typeof value === 'object' && 'id' in value ? String((value as { id: unknown }).id) : null

/**
 * Approved comments of a post, threaded, plus the open/closed state. Returns null when comments
 * are off for this post (globally or per post), so the theme renders nothing at all.
 */
export async function loadComments({
  now = Date.now(),
  payload,
  post,
  settings,
}: {
  now?: number
  payload: Payload
  post: Post
  settings: SiteSetting
}): Promise<CommentsData | null> {
  const rules = commentSettings(settings)
  if (!rules.enabled || post.allowComments === false) return null

  const found = await payload.find({
    collection: 'comments',
    depth: 0,
    limit: 1000,
    overrideAccess: true,
    pagination: false,
    select: { authorName: true, authorUrl: true, body: true, createdAt: true, parent: true },
    sort: 'createdAt',
    where: { and: [{ post: { equals: post.id } }, { status: { equals: 'approved' } }] },
  })

  const flat: PublicComment[] = found.docs.map((doc) => ({
    authorName: doc.authorName,
    authorUrl: doc.authorUrl ?? null,
    body: doc.body,
    createdAt: doc.createdAt,
    id: doc.id,
    parent: parentId(doc.parent),
  }))

  const closed = commentsClosed({ closeAfterDays: rules.closeAfterDays, now, publishedAt: post.publishedAt })
  return {
    closedMessage: closed ? 'Comments are closed on this post.' : null,
    count: flat.length,
    open: !closed,
    settings: { requireNameEmail: rules.requireNameEmail, threadDepth: rules.threadDepth },
    threads: buildCommentTree(flat, rules.threadDepth),
    token: signCommentToken(post.id, now),
  }
}

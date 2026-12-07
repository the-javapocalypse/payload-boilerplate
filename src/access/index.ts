import type { Access, CollectionBeforeChangeHook, FieldAccess, Where } from 'payload'
import { APIError } from 'payload'

export type Role = 'administrator' | 'editor' | 'author' | 'contributor'

type MaybeUser = { id?: number | string; role?: string | null } | null | undefined

export const isAdminUser = (user: MaybeUser): boolean => user?.role === 'administrator'

export const isAdminOrEditorUser = (user: MaybeUser): boolean =>
  user?.role === 'administrator' || user?.role === 'editor'

export const isAdmin: Access = ({ req: { user } }) => isAdminUser(user)

export const isAdminOrEditor: Access = ({ req: { user } }) => isAdminOrEditorUser(user)

export const isLoggedIn: Access = ({ req: { user } }) => Boolean(user)

export const isAdminField: FieldAccess = ({ req: { user } }) => isAdminUser(user)

export const isAdminOrEditorField: FieldAccess = ({ req: { user } }) => isAdminOrEditorUser(user)

export const isLoggedInField: FieldAccess = ({ req: { user } }) => Boolean(user)

/** Admin/editor: every post. Author/contributor: only posts whose `author` is themselves. */
export const canEditPost: Access = ({ req: { user } }): boolean | Where => {
  if (!user) return false
  if (isAdminOrEditorUser(user)) return true
  return { author: { equals: user.id } }
}

/** Admin: everyone. Others: only their own user document. */
export const adminOrSelf: Access = ({ req: { user } }): boolean | Where => {
  if (!user) return false
  if (isAdminUser(user)) return true
  return { id: { equals: user.id } }
}

/** Contributors may save drafts but never publish. */
export function canPublish(user: MaybeUser): boolean {
  return Boolean(user) && user?.role !== 'contributor'
}

/** Anonymous visitors only see published documents; logged-in users see everything. */
export const publishedOrLoggedIn: Access = ({ req: { user } }) => {
  if (user) return true
  return { _status: { equals: 'published' } }
}

/** beforeChange hook: contributors can save drafts but never publish. `noun` is used in the error message. */
export const enforceCanPublish =
  (noun: string): CollectionBeforeChangeHook =>
  ({ data, req }) => {
    if (req.user && data?._status === 'published' && !canPublish(req.user)) {
      throw new APIError(
        `Contributors can save drafts but cannot publish. Ask an author or editor to publish this ${noun}.`,
        403,
      )
    }
    return data
  }

/**
 * Posts: logged-in users see everything. Anonymous visitors see published posts that are not
 * private (password-protected posts are listed; their body is gated by the frontend).
 */
export const postsReadAccess: Access = ({ req: { user } }): boolean | Where => {
  if (user) return true
  const where: Where = {
    and: [{ _status: { equals: 'published' } }, { visibility: { not_equals: 'private' } }],
  }
  return where
}

/**
 * Comments: the public sees approved comments only. Admin/editor see everything; other logged-in
 * users see approved ones plus every comment on their own posts. Private fields (email, ip hash,
 * user agent) are additionally gated per field.
 */
export const commentsReadAccess: Access = ({ req: { user } }): boolean | Where => {
  if (isAdminOrEditorUser(user)) return true
  if (!user) return { status: { equals: 'approved' } }
  return {
    or: [{ status: { equals: 'approved' } }, { 'post.author': { equals: user.id } }],
  }
}

/** Moderation (update/delete): admin/editor, or the author of the post the comment is on. Contributors never. */
export const commentsModerateAccess: Access = ({ req: { user } }): boolean | Where => {
  if (!user) return false
  if (isAdminOrEditorUser(user)) return true
  if (user.role === 'contributor') return false
  return { 'post.author': { equals: user.id } }
}

/** Author (or above) can upload; contributors cannot (WordPress: contributors have no upload_files). */
export const canUploadMedia: Access = ({ req: { user } }) => Boolean(user) && user?.role !== 'contributor'

/**
 * Body fields of a password-protected post. The public site gates them in the frontend, but REST and
 * GraphQL would otherwise return them to anyone, so anonymous reads of such a post never include them.
 * Local API calls that use overrideAccess (the frontend) are unaffected.
 */
export const hideFromAnonymousWhenPasswordProtected: FieldAccess = ({ doc, req: { user } }) => {
  if (user) return true
  return (doc as { visibility?: string } | undefined)?.visibility !== 'password'
}

/** The post password itself: admin/editor, or the post's own author. Never anonymous, never other authors. */
export const postPasswordRead: FieldAccess = ({ doc, req: { user } }) => {
  if (!user) return false
  if (isAdminOrEditorUser(user)) return true
  const author = (doc as { author?: unknown } | undefined)?.author
  const authorId = author && typeof author === 'object' ? (author as { id?: unknown }).id : author
  return authorId != null && String(authorId) === String(user.id)
}

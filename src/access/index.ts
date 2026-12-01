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

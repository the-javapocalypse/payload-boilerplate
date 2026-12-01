import type { Access, FieldAccess, Where } from 'payload'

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

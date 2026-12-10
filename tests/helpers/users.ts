/**
 * DB-free user stand-ins for access/loader tests.
 *
 *   fakeUser('editor')          -> { id: 2, role: 'editor', email, collection: 'users', ... }
 *   fakeReq(fakeUser('author')) -> `{ req: { user } }` shaped like Payload access-function args
 *
 * For real users stored in the test DB use `seed.loginAs(role)` from ./payload.
 */
export const ROLES = ['administrator', 'editor', 'author', 'contributor'] as const
export type Role = (typeof ROLES)[number]

const ROLE_IDS: Record<Role, number> = { administrator: 9001, author: 9003, contributor: 9004, editor: 9002 }

export function fakeUser(role: Role, extra: Record<string, unknown> = {}) {
  return {
    collection: 'users' as const,
    displayName: `Fake ${role}`,
    email: `fake-${role}@example.test`,
    id: ROLE_IDS[role],
    role,
    ...extra,
  }
}

/** Arguments for access functions: `isAdmin(fakeReq(fakeUser('editor')))`; `null` = logged out. */
export function fakeReq(user: ReturnType<typeof fakeUser> | null, extra: Record<string, unknown> = {}) {
  return { req: { user, ...extra } } as never
}

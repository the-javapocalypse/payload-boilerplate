import { describe, expect, it } from 'vitest'

import {
  adminOrSelf,
  canEditPost,
  canPublish,
  isAdmin,
  isAdminOrEditor,
  isLoggedIn,
} from '@/access'

const req = (user: { id: string; role: string } | null) => ({ req: { user } }) as never
const roles = ['administrator', 'editor', 'author', 'contributor'] as const

describe('access helpers', () => {
  it('isAdmin only allows administrators', () => {
    expect(isAdmin(req({ id: '1', role: 'administrator' }))).toBe(true)
    for (const role of roles.slice(1)) expect(isAdmin(req({ id: '1', role }))).toBe(false)
    expect(isAdmin(req(null))).toBe(false)
  })

  it('isAdminOrEditor allows administrators and editors', () => {
    expect(isAdminOrEditor(req({ id: '1', role: 'editor' }))).toBe(true)
    expect(isAdminOrEditor(req({ id: '1', role: 'administrator' }))).toBe(true)
    expect(isAdminOrEditor(req({ id: '1', role: 'author' }))).toBe(false)
    expect(isAdminOrEditor(req(null))).toBe(false)
  })

  it('isLoggedIn requires a user', () => {
    expect(isLoggedIn(req({ id: '1', role: 'contributor' }))).toBe(true)
    expect(isLoggedIn(req(null))).toBe(false)
  })

  it('canEditPost: all for admin/editor, own posts for author/contributor', () => {
    expect(canEditPost(req({ id: '1', role: 'administrator' }))).toBe(true)
    expect(canEditPost(req({ id: '2', role: 'editor' }))).toBe(true)
    expect(canEditPost(req({ id: '3', role: 'author' }))).toEqual({ author: { equals: '3' } })
    expect(canEditPost(req({ id: '4', role: 'contributor' }))).toEqual({ author: { equals: '4' } })
    expect(canEditPost(req(null))).toBe(false)
  })

  it('adminOrSelf limits non-admins to their own user', () => {
    expect(adminOrSelf(req({ id: '1', role: 'administrator' }))).toBe(true)
    expect(adminOrSelf(req({ id: '5', role: 'author' }))).toEqual({ id: { equals: '5' } })
    expect(adminOrSelf(req(null))).toBe(false)
  })

  it('canPublish blocks contributors only', () => {
    expect(canPublish({ role: 'contributor' })).toBe(false)
    expect(canPublish(null)).toBe(false)
    for (const role of roles.slice(0, 3)) expect(canPublish({ role })).toBe(true)
  })
})

import '../helpers/nextMocks'

import type { Payload } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getAdminBarUser } from '@/frontend/AdminBar'
import { getCurrentUser } from '@/frontend/data/currentUser'

import { resetNextMocks, setCookies } from '../helpers/nextMocks'

vi.mock('@/frontend/data/currentUser', () => ({ getCurrentUser: vi.fn() }))

const payload = { config: { cookiePrefix: 'payload' } } as unknown as Payload
const current = vi.mocked(getCurrentUser)

beforeEach(() => {
  resetNextMocks()
  current.mockReset()
})

describe('getAdminBarUser', () => {
  it('never touches auth for anonymous visitors (no auth cookie)', async () => {
    setCookies({ other: 'x' })
    expect(await getAdminBarUser(payload)).toBeNull()
    expect(current).not.toHaveBeenCalled()
  })

  it('uses the configured cookie prefix', async () => {
    setCookies({ 'custom-token': 't' })
    current.mockResolvedValue({ displayName: 'Ann', email: 'a@x.test', id: 1 } as never)
    expect(await getAdminBarUser({ config: { cookiePrefix: 'custom' } } as unknown as Payload)).toEqual({ id: 1, name: 'Ann' })
    expect(await getAdminBarUser(payload)).toBeNull()
  })

  it('is null when the token no longer maps to a user', async () => {
    setCookies({ 'payload-token': 't' })
    current.mockResolvedValue(null as never)
    expect(await getAdminBarUser(payload)).toBeNull()
  })

  it('falls back to the email when the display name is blank or not a string', async () => {
    setCookies({ 'payload-token': 't' })
    current.mockResolvedValue({ displayName: '   ', email: 'a@x.test', id: 2 } as never)
    expect(await getAdminBarUser(payload)).toEqual({ id: 2, name: 'a@x.test' })
    current.mockResolvedValue({ displayName: null, email: 'b@x.test', id: 3 } as never)
    expect(await getAdminBarUser(payload)).toEqual({ id: 3, name: 'b@x.test' })
  })

  it('is null (the bar is simply hidden) if loading the user throws', async () => {
    setCookies({ 'payload-token': 't' })
    current.mockRejectedValue(new Error('boom'))
    expect(await getAdminBarUser(payload)).toBeNull()
  })
})

import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

let payload: Payload
const created: { users: (number | string)[]; posts: (number | string)[] } = { users: [], posts: [] }

describe('roles and authors', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    for (const id of created.posts) await payload.delete({ collection: 'posts', id })
    for (const id of created.users) await payload.delete({ collection: 'users', id })
  })

  it('fills displayName and slug from the email', async () => {
    const user = await payload.create({
      collection: 'users',
      data: { email: 'roles-test@example.test', password: 'pw-roles-test-1', role: 'contributor' },
    })
    created.users.push(user.id)
    expect(user.displayName).toBe('roles-test')
    expect(user.slug).toBe('roles-test')
  })

  it('stops contributors publishing but lets them save drafts', async () => {
    const contributor = await payload.create({
      collection: 'users',
      data: { email: 'roles-contrib@example.test', password: 'pw-roles-test-1', role: 'contributor' },
    })
    created.users.push(contributor.id)
    const user = { ...contributor, collection: 'users' as const }

    const draft = await payload.create({
      collection: 'posts',
      data: { title: 'Roles draft', slug: 'roles-draft-test', _status: 'draft' },
      draft: true,
      depth: 0,
      overrideAccess: false,
      user,
    })
    created.posts.push(draft.id)
    expect(draft.author).toBe(contributor.id)

    await expect(
      payload.update({
        collection: 'posts',
        id: draft.id,
        data: { _status: 'published' },
        overrideAccess: false,
        user,
      }),
    ).rejects.toThrow(/cannot publish/)
  })
})

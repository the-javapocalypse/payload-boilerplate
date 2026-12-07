import { getPayload, type Payload } from 'payload'
import config from '@/payload.config'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { clientIp, rateLimitFor, RATE_LIMIT_MAX, SHARED_BUCKET_MAX } from '@/frontend/antispam'
import { requirePayloadSecret, csrfOrigins } from '@/utilities/security'
import { resetUnlockAttempts, unlockAttemptAllowed } from '@/utilities/postPassword'

let payload: Payload
const ids = {
  comments: [] as number[],
  forms: [] as number[],
  posts: [] as number[],
  presets: [] as number[],
  submissions: [] as number[],
  patterns: [] as number[],
  users: [] as number[],
}
const SECRET_PW = 'int-sec-post-password'
let passwordPostId: number
let authorId: number
const actors: Record<string, never> = {} as never

const asUser = (u: { id: number | string; role?: string | null }) => ({ ...u, collection: 'users' as const }) as never

/** Every response key set of a document, nested, as dotted paths (to assert a field never appears). */
const deepKeys = (value: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(value)) value.forEach((v) => deepKeys(v, out))
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.add(k)
      deepKeys(v, out)
    }
  }
  return out
}

describe('security: access matrix', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    for (const role of ['administrator', 'editor', 'author', 'contributor'] as const) {
      const u = await payload.create({
        collection: 'users',
        data: { email: `sec-${role}@example.test`, password: 'pw-sec-test-1', role },
      })
      ids.users.push(u.id)
      ;(actors as Record<string, unknown>)[role] = asUser(u)
      if (role === 'author') authorId = u.id
    }
    const post = await payload.create({
      collection: 'posts',
      data: {
        _status: 'published',
        author: authorId,
        layout: [{ blockType: 'html', code: '<i>x</i>' } as never],
        password: SECRET_PW,
        publishedAt: new Date().toISOString(),
        slug: 'sec-password-post',
        title: 'Sec password post',
        visibility: 'password',
      },
      overrideAccess: true,
    })
    passwordPostId = post.id
    ids.posts.push(post.id)

    const comment = await payload.create({
      collection: 'comments',
      data: {
        authorEmail: 'secret-reader@example.test',
        authorName: 'Reader',
        body: 'Approved comment',
        ipHash: 'abcdef-hash',
        post: post.id,
        status: 'approved',
        userAgent: 'SecAgent/1.0',
      },
      overrideAccess: true,
    })
    ids.comments.push(comment.id)

    const form = await payload.create({
      collection: 'forms',
      data: {
        confirmationMessage: {
          root: {
            children: [{ children: [{ text: 'Thanks', type: 'text', version: 1 }], type: 'paragraph', version: 1 }],
            direction: 'ltr',
            format: '',
            indent: 0,
            type: 'root',
            version: 1,
          },
        },
        confirmationType: 'message',
        fields: [],
        title: 'sec-form',
      } as never,
      overrideAccess: true,
    })
    ids.forms.push(form.id)
    const submission = await payload.create({
      collection: 'form-submissions',
      data: { form: form.id, ipHash: 'sub-hash', submissionData: [{ field: 'email', value: 'private@example.test' }] } as never,
      overrideAccess: true,
    })
    ids.submissions.push(submission.id)
  })

  afterAll(async () => {
    for (const id of ids.submissions) await payload.delete({ collection: 'form-submissions', id, overrideAccess: true })
    for (const id of ids.forms) await payload.delete({ collection: 'forms', id, overrideAccess: true })
    for (const id of ids.comments) await payload.delete({ collection: 'comments', id, overrideAccess: true })
    for (const id of ids.presets) await payload.delete({ collection: 'presets', id, overrideAccess: true })
    for (const id of ids.patterns) await payload.delete({ collection: 'reusable-blocks', id, overrideAccess: true })
    for (const id of ids.posts) await payload.delete({ collection: 'posts', id, overrideAccess: true })
    for (const id of ids.users) await payload.delete({ collection: 'users', id, overrideAccess: true })
  })

  it('anonymous users reads never include email, role or sessions', async () => {
    const res = await payload.find({ collection: 'users', overrideAccess: false, depth: 0 })
    expect(res.docs.length).toBeGreaterThan(0)
    const keys = deepKeys(res.docs)
    for (const hidden of ['email', 'role', 'password', 'hash', 'salt', 'resetPasswordToken', 'loginAttempts', 'lockUntil'])
      expect(keys.has(hidden), hidden).toBe(false)
    expect(res.docs.every((d) => !(d.sessions && d.sessions.length))).toBe(true)
  })

  it('anonymous cannot probe hidden fields through filters', async () => {
    const byEmail = await payload
      .find({ collection: 'users', overrideAccess: false, where: { email: { like: 'sec-admin' } } })
      .then((r) => r.totalDocs, () => 0)
    expect(byEmail).toBe(0)
    const byPassword = await payload
      .find({ collection: 'posts', overrideAccess: false, where: { password: { like: 'int-sec' } } })
      .then((r) => r.totalDocs, () => 0)
    expect(byPassword).toBe(0)
    const byCommentEmail = await payload
      .find({ collection: 'comments', overrideAccess: false, where: { authorEmail: { like: 'secret-reader' } } })
      .then((r) => r.totalDocs, () => 0)
    expect(byCommentEmail).toBe(0)
  })

  it('anonymous post reads omit the password and the body of a password-protected post', async () => {
    const res = await payload.find({
      collection: 'posts',
      depth: 2,
      overrideAccess: false,
      where: { id: { equals: passwordPostId } },
    })
    expect(res.docs).toHaveLength(1)
    const doc = res.docs[0] as unknown as Record<string, unknown>
    expect(doc.title).toBe('Sec password post')
    expect(doc.password).toBeUndefined()
    expect(doc.layout ?? []).toEqual([])
    expect(doc.content).toBeUndefined()
    expect(JSON.stringify(doc)).not.toContain(SECRET_PW)
    // The populated author never carries an email either (relationships honour field access).
    const author = doc.author as Record<string, unknown>
    expect(author && typeof author === 'object' ? 'email' in author : false).toBe(false)
    // findByID too.
    const one = await payload.findByID({ collection: 'posts', id: passwordPostId, overrideAccess: false })
    expect(one.layout ?? []).toEqual([])
  })

  it('logged-in readers still get the body; the password only goes to editors and the post author', async () => {
    const asEditor = await payload.findByID({ collection: 'posts', id: passwordPostId, overrideAccess: false, user: actors.editor })
    expect(asEditor.layout?.length).toBe(1)
    expect(asEditor.password).toBe(SECRET_PW)
    const asAuthor = await payload.findByID({ collection: 'posts', id: passwordPostId, depth: 0, overrideAccess: false, user: actors.author })
    expect(asAuthor.password).toBe(SECRET_PW)
    const asContributor = await payload.findByID({ collection: 'posts', id: passwordPostId, overrideAccess: false, user: actors.contributor })
    expect(asContributor.password).toBeUndefined()
    expect(asContributor.layout?.length).toBe(1)
  })

  it('anonymous comments reads: approved only, no email / ipHash / userAgent / user', async () => {
    const res = await payload.find({ collection: 'comments', depth: 2, overrideAccess: false })
    expect(res.docs.length).toBeGreaterThan(0)
    const keys = deepKeys(res.docs)
    for (const hidden of ['authorEmail', 'ipHash', 'userAgent', 'user']) expect(keys.has(hidden), hidden).toBe(false)
    expect(res.docs.every((d) => d.status === 'approved')).toBe(true)
  })

  it('anonymous cannot read form submissions or forms; editors cannot see ipHash', async () => {
    await expect(payload.find({ collection: 'form-submissions', overrideAccess: false })).rejects.toThrow()
    await expect(payload.find({ collection: 'forms', overrideAccess: false })).rejects.toThrow()
    await expect(
      payload.create({ collection: 'form-submissions', data: { form: ids.forms[0], submissionData: [] } as never, overrideAccess: false }),
    ).rejects.toThrow()
    const asAdmin = await payload.find({ collection: 'form-submissions', overrideAccess: false, user: actors.administrator })
    expect(asAdmin.docs.length).toBeGreaterThan(0)
    expect(deepKeys(asAdmin.docs).has('ipHash')).toBe(false)
  })

  it('internal and plugin collections are closed to anonymous visitors', async () => {
    for (const collection of ['redirects', 'presets', 'payload-jobs', 'payload-folders', 'payload-preferences'] as const) {
      await expect(payload.find({ collection, overrideAccess: false }), collection).rejects.toThrow()
    }
  })

  it('site-wide settings: only administrators change site settings; keyword lists are not public', async () => {
    for (const role of ['contributor', 'author', 'editor']) {
      await expect(
        payload.updateGlobal({ slug: 'site-settings', data: { tagline: 'hacked' }, overrideAccess: false, user: actors[role] }),
        role,
      ).rejects.toThrow()
    }
    const anon = await payload.findGlobal({ slug: 'site-settings', overrideAccess: false })
    expect(deepKeys(anon).has('commentModerationKeywords')).toBe(false)
    expect(deepKeys(anon).has('commentBlocklistKeywords')).toBe(false)
  })

  it('appearance, menus and presets are admin/editor only to change', async () => {
    for (const role of ['contributor', 'author']) {
      await expect(
        payload.updateGlobal({ slug: 'appearance-settings' as never, data: {} as never, overrideAccess: false, user: actors[role] }),
        `appearance ${role}`,
      ).rejects.toThrow()
      await expect(
        payload.create({ collection: 'menus', data: {} as never, overrideAccess: false, user: actors[role] }),
        `menus ${role}`,
      ).rejects.toThrow()
      await expect(
        payload.create({ collection: 'presets', data: { name: 'x' } as never, overrideAccess: false, user: actors[role] }),
        `presets ${role}`,
      ).rejects.toThrow()
    }
    await expect(
      payload.updateGlobal({ slug: 'appearance-settings' as never, data: {} as never, overrideAccess: false, user: actors.editor }),
    ).resolves.toBeTruthy()
  })

  it('media: contributors cannot upload; only admin/editor edit or delete', async () => {
    await expect(
      payload.create({ collection: 'media', data: { alt: 'x' }, overrideAccess: false, user: actors.contributor }),
    ).rejects.toThrow(/not allowed/i)
    await expect(
      payload.delete({ collection: 'media', where: { id: { equals: -1 } }, overrideAccess: false, user: actors.author }),
    ).rejects.toThrow(/not allowed/i)
  })

  it('users: a non-admin cannot change their own role or read others', async () => {
    const self = actors.contributor as unknown as { id: number }
    const updated = await payload.update({
      collection: 'users',
      data: { role: 'administrator' } as never,
      id: self.id,
      overrideAccess: false,
      user: actors.contributor,
    })
    expect((updated as { role?: string }).role).toBe('contributor')
    await expect(
      payload.update({ collection: 'users', data: { displayName: 'x' }, id: authorId, overrideAccess: false, user: actors.contributor }),
    ).rejects.toThrow()
  })

  it('custom HTML cannot be smuggled by editors through synced patterns or presets', async () => {
    const pattern = await payload.create({
      collection: 'reusable-blocks',
      data: { layout: [{ blockType: 'html', code: '<script>alert(1)</script>' } as never], title: 'sec-pattern' },
      overrideAccess: false,
      user: actors.editor,
    })
    ids.patterns.push(pattern.id)
    const stored = await payload.findByID({ collection: 'reusable-blocks', id: pattern.id, overrideAccess: true })
    expect(JSON.stringify(stored.layout)).not.toContain('<script>')

    const preset = await payload
      .create({
        collection: 'presets',
        data: { name: 'sec-preset', presetBlock: [{ blockType: 'html', code: '<script>alert(2)</script>' }] } as never,
        overrideAccess: false,
        user: actors.editor,
      })
      .catch((error) => ({ error }))
    if ('id' in preset) {
      ids.presets.push(preset.id as number)
      const row = await payload.findByID({ collection: 'presets', id: preset.id as number, overrideAccess: true })
      expect(JSON.stringify(row)).not.toContain('<script>')
    }
  })
})

describe('security: helpers', () => {
  it('clientIp ignores proxy headers unless TRUST_PROXY_HEADERS is set', () => {
    const h = new Headers({ 'x-forwarded-for': '6.6.6.6, 203.0.113.9', 'x-real-ip': '7.7.7.7' })
    expect(clientIp(h, {})).toBeNull()
    expect(clientIp(h, { TRUST_PROXY_HEADERS: 'false' })).toBeNull()
  })

  it('clientIp trusts only the entry our proxy appended (rightmost), never client-supplied ones', () => {
    const env = { TRUST_PROXY_HEADERS: 'true' }
    expect(clientIp(new Headers({ 'x-forwarded-for': '6.6.6.6, 203.0.113.9' }), env)).toBe('203.0.113.9')
    expect(clientIp(new Headers({ 'x-forwarded-for': '6.6.6.6, 198.51.100.1, 203.0.113.9' }), { ...env, TRUST_PROXY_HOPS: '2' })).toBe('198.51.100.1')
    expect(clientIp(new Headers({ 'x-forwarded-for': 'not-an-ip' }), env)).toBeNull()
    expect(clientIp(new Headers({ 'x-real-ip': '203.0.113.5' }), env)).toBe('203.0.113.5')
  })

  it('the shared bucket (unknown IP) has a higher cap than a known IP', () => {
    expect(rateLimitFor('203.0.113.9')).toBe(RATE_LIMIT_MAX)
    expect(rateLimitFor(null)).toBe(SHARED_BUCKET_MAX)
    expect(SHARED_BUCKET_MAX).toBeGreaterThan(RATE_LIMIT_MAX)
  })

  it('password unlock attempts are throttled per key and expire', () => {
    resetUnlockAttempts()
    const t0 = 1_000_000
    for (let i = 0; i < 3; i += 1) expect(unlockAttemptAllowed('k', 3, t0 + i)).toBe(true)
    expect(unlockAttemptAllowed('k', 3, t0 + 10)).toBe(false)
    expect(unlockAttemptAllowed('other', 3, t0 + 10)).toBe(true)
    expect(unlockAttemptAllowed('k', 3, t0 + 11 * 60 * 1000)).toBe(true)
    resetUnlockAttempts()
  })

  it('requirePayloadSecret fails fast when missing, and when weak in production', () => {
    expect(() => requirePayloadSecret({})).toThrow(/PAYLOAD_SECRET is not set/)
    expect(() => requirePayloadSecret({ PAYLOAD_SECRET: '  ' })).toThrow()
    expect(requirePayloadSecret({ PAYLOAD_SECRET: 'dev-secret' })).toBe('dev-secret')
    expect(() => requirePayloadSecret({ NODE_ENV: 'production', PAYLOAD_SECRET: 'short' })).toThrow(/too weak/)
    expect(() => requirePayloadSecret({ NODE_ENV: 'production', PAYLOAD_SECRET: 'YOUR_SECRET_HERE' })).toThrow()
    expect(requirePayloadSecret({ NODE_ENV: 'production', PAYLOAD_SECRET: 'a'.repeat(40) })).toBe('a'.repeat(40))
    expect(requirePayloadSecret({ NEXT_PHASE: 'phase-production-build', NODE_ENV: 'production' })).toBeTruthy()
  })

  it('csrfOrigins derives origins from the server URL and CSRF_ORIGINS', () => {
    expect(csrfOrigins({})).toEqual([])
    expect(csrfOrigins({ NEXT_PUBLIC_SERVER_URL: 'http://localhost:3000' })).toEqual(['http://localhost:3000', 'http://127.0.0.1:3000'])
    expect(csrfOrigins({ NEXT_PUBLIC_SERVER_URL: 'https://blog.example/', CSRF_ORIGINS: 'https://www.blog.example, bad' })).toEqual([
      'https://blog.example',
      'https://www.blog.example',
    ])
  })
})

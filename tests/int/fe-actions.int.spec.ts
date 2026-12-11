import '../helpers/nextMocks'
import '../helpers/frontend'

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { signFormToken } from '@/frontend/antispam'
import { submitCommentAction } from '@/frontend/comments/actions'
import { submitFormAction } from '@/frontend/forms/actions'
import { FormBlockServer } from '@/frontend/forms/FormBlockServer'
import { FORM_TOKEN_SCOPE } from '@/frontend/forms/submit'
import { signCommentToken } from '@/utilities/comments'
import { postUnlockCookieName, signPostUnlock } from '@/utilities/postPassword'

import { patchSettings, signInAs } from '../helpers/frontend'
import { nextSpies, resetNextMocks, setCookies, setHeaders } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'
import { parseHtml, renderServer, textOf } from '../helpers/render'

const seed = setupSeed()
const formIds: string[] = []

beforeEach(() => {
  resetNextMocks()
  vi.unstubAllEnvs()
})

afterAll(async () => {
  const payload = await getTestPayload()
  for (const id of formIds) {
    for (const row of (await payload.find({ collection: 'form-submissions', limit: 100, overrideAccess: true, where: { form: { equals: id } } })).docs) {
      await payload.delete({ collection: 'form-submissions', id: row.id, overrideAccess: true }).catch(() => undefined)
    }
    await payload.delete({ collection: 'forms', id, overrideAccess: true }).catch(() => undefined)
  }
})

const rich = (text: string) => ({
  root: {
    children: [{ children: [{ detail: 0, format: 0, mode: 'normal', style: '', text, type: 'text', version: 1 }], direction: 'ltr', format: '', indent: 0, type: 'paragraph', version: 1 }],
    direction: 'ltr',
    format: '',
    indent: 0,
    type: 'root',
    version: 1,
  },
})

async function makeForm(data: Record<string, unknown> = {}) {
  const payload = await getTestPayload()
  const form = await payload.create({
    collection: 'forms',
    data: {
      confirmationMessage: rich('Thanks'),
      confirmationType: 'message',
      fields: [
        { blockType: 'text', label: 'Name', name: 'name', required: true },
        { blockType: 'email', label: 'Email', name: 'email', required: true },
      ],
      title: seed.unique('fe-form'),
      ...data,
    } as never,
    overrideAccess: true,
  })
  formIds.push(form.id)
  return form
}

const formData = (values: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(values)) fd.set(k, v)
  return fd
}

describe('submitFormAction', () => {
  it('rejects a missing or non-numeric form id', async () => {
    expect(await submitFormAction(null, formData({}))).toEqual({ message: 'This form is no longer available.', ok: false })
    expect(await submitFormAction(null, formData({ __formId: 'abc' }))).toMatchObject({ ok: false })
  })

  it('stores a valid submission and ignores reserved keys and file values', async () => {
    const form = await makeForm()
    const token = signFormToken(FORM_TOKEN_SCOPE, form.id, Date.now() - 10_000)
    const fd = formData({ __formId: String(form.id), __token: token, email: 'a@example.test', name: 'Ann' })
    fd.set('upload', new Blob(['x']), 'x.txt')
    const result = await submitFormAction(null, fd)
    expect(result).toMatchObject({ ok: true, outcome: 'stored' })
    const payload = await getTestPayload()
    const rows = await payload.find({ collection: 'form-submissions', overrideAccess: true, where: { form: { equals: form.id } } })
    expect(rows.totalDocs).toBe(1)
    const keys = (rows.docs[0].submissionData as { field: string }[]).map((e) => e.field).sort()
    expect(keys).toEqual(['email', 'name'])
  })

  it('shows validation errors, expired/too-fast tokens, and silently drops honeypot hits', async () => {
    const form = await makeForm()
    const good = signFormToken(FORM_TOKEN_SCOPE, form.id, Date.now() - 10_000)
    const bad = await submitFormAction(null, formData({ __formId: String(form.id), __token: good, email: 'nope', name: '' }))
    expect(bad).toMatchObject({ message: 'Please fix the highlighted fields.', ok: false })
    expect(Object.keys(bad.errors ?? {}).sort()).toEqual(['email', 'name'])

    const fast = signFormToken(FORM_TOKEN_SCOPE, form.id, Date.now())
    expect((await submitFormAction(null, formData({ __formId: String(form.id), __token: fast, email: 'a@example.test', name: 'A' }))).message).toMatch(/quick/)
    expect((await submitFormAction(null, formData({ __formId: String(form.id), email: 'a@example.test', name: 'A' }))).message).toMatch(/expired/)

    const dropped = await submitFormAction(null, formData({ __formId: String(form.id), email: 'a@example.test', name: 'A', website_url_confirm: 'http://spam' }))
    expect(dropped).toMatchObject({ ok: true, outcome: 'dropped' })
    const payload = await getTestPayload()
    expect((await payload.count({ collection: 'form-submissions', overrideAccess: true, where: { form: { equals: form.id } } })).totalDocs).toBe(0)
  })

  it('rate limits per proxy-reported IP only when proxy headers are trusted', async () => {
    const form = await makeForm()
    vi.stubEnv('TRUST_PROXY_HEADERS', 'true')
    const ip = '203.0.113.77'
    setHeaders({ 'x-forwarded-for': ip })
    const submit = () =>
      submitFormAction(null, formData({ __formId: String(form.id), __token: signFormToken(FORM_TOKEN_SCOPE, form.id, Date.now() - 10_000), email: 'a@example.test', name: 'A' }))
    for (let i = 0; i < 5; i += 1) expect((await submit()).ok).toBe(true)
    expect(await submit()).toMatchObject({ message: expect.stringMatching(/too fast/), ok: false })
  })
})

describe('FormBlockServer', () => {
  it('renders a placeholder when no form (or a missing one) is chosen', async () => {
    for (const form of [null, undefined, '64f0000000000000000fffff']) {
      const out = await renderServer(FormBlockServer, { form, path: 'layout.1' })
      expect(textOf(out)).toBe('Choose a form for this block.')
    }
  })

  it('renders every field type, the intro and the default submit label', async () => {
    const form = await makeForm({
      fields: [
        { blockType: 'text', defaultValue: 'preset', label: 'Name', name: 'name', required: true },
        { blockType: 'email', label: 'Email', name: 'email' },
        { blockType: 'number', defaultValue: 7, label: 'Qty', name: 'qty' },
        { blockType: 'textarea', label: 'Note', name: 'note' },
        { blockType: 'checkbox', defaultValue: true, label: 'Agree', name: 'agree', required: true },
        { blockType: 'select', label: 'Pick', name: 'pick', options: [{ label: 'One', value: 'one' }, { label: 'Two', value: 'two' }] },
        { blockType: 'message', message: rich('Read this first') },
      ],
      submitButtonLabel: '',
    })
    const out = await renderServer(FormBlockServer, { form: form.id, intro: 'Get in touch', path: 'layout.3' })
    const doc = parseHtml(out)
    expect(doc.querySelector('.form-block-intro')?.textContent).toBe('Get in touch')
    expect((doc.querySelector('input[name="name"]') as HTMLInputElement).defaultValue).toBe('preset')
    expect(doc.querySelector('input[name="email"]')?.getAttribute('type')).toBe('email')
    expect((doc.querySelector('input[name="qty"]') as HTMLInputElement).defaultValue).toBe('7')
    // the form-builder plugin stores no placeholder, so none is rendered
    expect(doc.querySelector('textarea[name="note"]')?.hasAttribute('placeholder')).toBe(false)
    expect(doc.querySelector('input[name="agree"]')?.hasAttribute('checked')).toBe(true)
    expect([...doc.querySelectorAll('select[name="pick"] option')].map((o) => o.textContent)).toEqual(['Select...', 'One', 'Two'])
    expect(doc.querySelector('.form-block-message')?.textContent).toContain('Read this first')
    expect(doc.querySelector('.form-block-submit')?.textContent).toBe('Send')
    expect((doc.querySelector('input[name="__formId"]') as HTMLInputElement).value).toBe(String(form.id))
    expect((doc.querySelector('input[name="__token"]') as HTMLInputElement).value).toMatch(/^\d+\.[0-9a-f]+$/)
    // honeypot is present and hidden from assistive tech
    expect(doc.querySelector('.form-block-hp')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('accepts a populated form document and a custom submit label', async () => {
    const form = await makeForm({ submitButtonLabel: 'Deliver' })
    const out = await renderServer(FormBlockServer, { form: form as never, path: 'layout.0' })
    expect(parseHtml(out).querySelector('.form-block-submit')?.textContent).toBe('Deliver')
    expect(parseHtml(out).querySelector('.form-block-intro')).toBeNull()
  })
})

describe('submitCommentAction', () => {
  const tokenFor = (postId: string) => signCommentToken(postId, Date.now() - 10_000)
  const fields = (postId: string, extra: Record<string, string> = {}) =>
    formData({ body: 'A thoughtful comment', email: 'reader@example.test', name: 'Reader', postId: String(postId), token: tokenFor(postId), ...extra })

  async function trackComments(postId: string) {
    const payload = await getTestPayload()
    const found = await payload.find({ collection: 'comments', depth: 0, overrideAccess: true, pagination: false, where: { post: { equals: postId } } })
    for (const doc of found.docs) seed.track('comments', doc.id)
    return found.docs
  }

  it('rejects a bad post id', async () => {
    expect(await submitCommentAction(null, formData({ postId: 'x' }))).toEqual({ message: 'This post is not open for comments.', ok: false })
  })

  it('anonymous comments wait for moderation and do not revalidate the post', async () => {
    const restore = await patchSettings({ commentsEnabled: true, commentsRequireApproval: true, commentsRequireNameEmail: true, commentsCloseAfterDays: 0 })
    try {
      const post = await seed.post({ publishedAt: new Date().toISOString() })
      const result = await submitCommentAction(null, fields(post.id))
      expect(result).toMatchObject({ ok: true, outcome: 'pending' })
      const docs = await trackComments(post.id)
      expect(docs).toHaveLength(1)
      expect(docs[0]).toMatchObject({ authorName: 'Reader', status: 'pending' })
      expect(docs[0].ipHash).toBeTruthy()
      expect(nextSpies.revalidatePath).not.toHaveBeenCalled()
    } finally {
      await restore()
    }
  })

  it('an administrator is approved straight away and the post path is revalidated', async () => {
    const restore = await patchSettings({ commentsEnabled: true, commentsRequireApproval: true, commentsCloseAfterDays: 0 })
    try {
      const post = await seed.post({ publishedAt: new Date().toISOString() })
      const admin = await seed.user('administrator', { displayName: 'The Boss' })
      await signInAs(admin)
      const result = await submitCommentAction(null, fields(post.id, { email: '', name: '' }))
      expect(result).toMatchObject({ message: 'Thanks. Your comment has been posted.', ok: true, outcome: 'approved' })
      expect(nextSpies.revalidatePath).toHaveBeenCalledWith(`/posts/${post.slug}`)
      const docs = await trackComments(post.id)
      expect(docs[0]).toMatchObject({ authorName: 'The Boss', status: 'approved', user: admin.id })
    } finally {
      await restore()
    }
  })

  it('password posts need the unlock cookie; a reply keeps its parent', async () => {
    const restore = await patchSettings({ commentsEnabled: true, commentsRequireApproval: false, commentsCloseAfterDays: 0 })
    try {
      const post = await seed.post({ password: 'open-sesame', publishedAt: new Date().toISOString(), visibility: 'password' })
      const locked = await submitCommentAction(null, fields(post.id))
      expect(locked).toEqual({ errors: undefined, message: 'Unlock the post to comment on it.', ok: false })

      setCookies({ [postUnlockCookieName(post.id)]: signPostUnlock(post.id, 'open-sesame') })
      const root = await submitCommentAction(null, fields(post.id))
      expect(root).toMatchObject({ ok: true, outcome: 'approved' })
      const [parent] = await trackComments(post.id)
      const reply = await submitCommentAction(null, fields(post.id, { body: 'A reply', parent: String(parent.id), website_url_confirm: '' }))
      expect(reply.ok).toBe(true)
      const all = await trackComments(post.id)
      expect(all.find((c) => c.body === 'A reply')?.parent).toBe(parent.id)
      // a wrong unlock cookie does not unlock
      setCookies({ [postUnlockCookieName(post.id)]: 'wrong' })
      expect((await submitCommentAction(null, fields(post.id))).ok).toBe(false)
    } finally {
      await restore()
    }
  })

  it('honeypot hits are dropped without storing anything', async () => {
    const post = await seed.post({ publishedAt: new Date().toISOString() })
    const result = await submitCommentAction(null, fields(post.id, { website_url_confirm: 'http://spam.test' }))
    expect(result).toMatchObject({ ok: true, outcome: 'dropped' })
    expect(await trackComments(post.id)).toHaveLength(0)
  })

  it('unknown posts are refused', async () => {
    expect(await submitCommentAction(null, fields('64f0000000000000000fffff'))).toMatchObject({ message: 'This post is not open for comments.', ok: false })
  })
})

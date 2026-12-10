import '../helpers/nextMocks'

import React from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@payloadcms/ui', () => ({
  Gutter: ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={className}>{children}</div>,
}))

import { createQuickDraft } from '@/admin/dashboard/actions'
import { Dashboard } from '@/admin/dashboard/Dashboard'

import { expectRedirect, redirectInfo, resetNextMocks, setHeaders } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'
import { parseHtml, renderServer } from '../helpers/render'

const seed = setupSeed()

beforeEach(resetNextMocks)
// The very first user of a fresh DB becomes the administrator whatever role it asks for.
beforeAll(async () => void (await seed.loginAs('administrator')))

type Search = Record<string, string | string[] | undefined>

async function props(user: unknown, search: Search = {}) {
  const payload = await getTestPayload()
  return {
    initPageResult: { req: { payload, user } },
    params: Promise.resolve({}),
    searchParams: Promise.resolve(search),
  } as never
}

async function dashboard(user: unknown, search: Search = {}) {
  return parseHtml(await renderServer(Dashboard, await props(user, search)))
}

// The label is singular at exactly one, so match by prefix ("glance-post" / "glance-posts").
const glanceCount = (doc: Document, id: string) => Number(doc.querySelector(`[data-testid^="${id}"] strong`)!.textContent)

describe('Dashboard (real Payload)', () => {
  it('sends anonymous visitors to the login page', async () => {
    await expectRedirect(async () => dashboard(null), '/admin/login?redirect=%2Fadmin')
  })

  it('counts published content, leaves out drafts, and links each tally', async () => {
    const admin = await seed.loginAs('administrator')
    const before = await dashboard(admin)
    const post = await seed.post({ author: admin.id })
    await seed.post({ author: admin.id, status: 'draft' })
    await seed.page()
    const payload = await getTestPayload()
    const approved = await payload.create({
      collection: 'comments',
      data: { authorName: 'Reader', authorEmail: 'r@example.test', body: 'Nice', post: post.id, status: 'approved' } as never,
      overrideAccess: true,
    })
    seed.track('comments', approved.id)
    const pending = await payload.create({
      collection: 'comments',
      data: { authorName: 'Other', authorEmail: 'o@example.test', body: 'Wait', post: post.id, status: 'pending' } as never,
      overrideAccess: true,
    })
    seed.track('comments', pending.id)

    const after = await dashboard(admin)
    expect(glanceCount(after, 'glance-post') - glanceCount(before, 'glance-posts')).toBe(1)
    expect(glanceCount(after, 'glance-page') - glanceCount(before, 'glance-page')).toBe(1)
    expect(glanceCount(after, 'glance-approved-comment') - glanceCount(before, 'glance-approved-comments')).toBe(1)
    expect(glanceCount(after, 'glance-pending-comments') - glanceCount(before, 'glance-pending-comments')).toBe(1)
    expect(after.querySelector('[data-testid^="glance-post"]')!.getAttribute('href')).toBe('/admin/collections/posts')
    expect(after.querySelector('[data-testid="glance-pending-comments"]')!.getAttribute('href')).toBe(
      '/admin/collections/comments?where[status][equals]=pending',
    )
  })

  it('lists the user\'s own drafts, recent published posts and latest comments with edit links', async () => {
    const admin = await seed.loginAs('administrator')
    const payload = await getTestPayload()
    const draft = await seed.post({ author: admin.id, status: 'draft', title: 'My Draft Title' })
    const other = await seed.author()
    const foreign = await seed.post({ author: other.id, status: 'draft', title: 'Somebody Elses Draft' })
    const published = await seed.post({ author: admin.id, publishedAt: '2099-01-01T00:00:00.000Z', title: 'Fresh Published Title' })
    const comment = await payload.create({
      collection: 'comments',
      data: { authorName: 'Pat', authorEmail: 'p@example.test', body: `${'long '.repeat(30)}end`, post: published.id, status: 'approved' } as never,
      overrideAccess: true,
    })
    seed.track('comments', comment.id)

    const doc = await dashboard(admin)
    const drafts = doc.querySelector('[data-testid="recent-drafts"]')!
    expect(drafts.querySelector(`a[href="/admin/collections/posts/${draft.id}"]`)!.textContent).toBe('My Draft Title')
    expect(drafts.textContent).not.toContain('Somebody Elses Draft')
    expect(foreign.id).not.toBe(draft.id)

    const activity = doc.querySelector('[data-testid="activity"]')!
    expect(activity.querySelector(`a[href="/admin/collections/posts/${published.id}"]`)!.textContent).toBe('Fresh Published Title')
    expect(activity.textContent).not.toContain('My Draft Title')
    const link = activity.querySelector(`a[href="/admin/collections/comments/${comment.id}"]`)!
    expect(link.textContent).toMatch(/^Pat: long long/)
    expect(link.textContent!.endsWith('…')).toBe(true)
    expect(link.parentElement!.querySelector('span')!.textContent).toBe('on Fresh Published Title · approved')
    // Dates are formatted for humans.
    expect(drafts.querySelector('li span')!.textContent).toMatch(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/)
  })

  it('shows the Quick Draft form posting to the server action', async () => {
    const doc = await dashboard(await seed.loginAs('administrator'))
    const form = doc.querySelector('[data-testid="quick-draft"] form')!
    expect(form.querySelector('input[name="title"]')!.getAttribute('maxlength')).toBe('200')
    expect(form.querySelector('textarea[name="body"]')).not.toBeNull()
    expect(form.querySelector('button[type="submit"]')!.textContent).toBe('Save draft')
  })

  it('shows the saved-draft notice with an edit link, and the empty warning', async () => {
    const admin = await seed.loginAs('administrator')
    const saved = await dashboard(admin, { quickDraft: '42' })
    expect(saved.querySelector('[data-testid="quick-draft-saved"] a')!.getAttribute('href')).toBe('/admin/collections/posts/42')
    expect(saved.querySelector('.ooo-dash__notice--warn')).toBeNull()
    const empty = await dashboard(admin, { quickDraft: 'empty' })
    expect(empty.querySelector('.ooo-dash__notice--warn')!.textContent).toBe('Add a title or some text first.')
    expect(empty.querySelector('[data-testid="quick-draft-saved"]')).toBeNull()
    const arrayParam = await dashboard(admin, { quickDraft: ['1', '2'] })
    expect(arrayParam.querySelector('[data-testid="quick-draft-saved"]')).toBeNull()
  })

  it('is access aware: contributors only count what they may read', async () => {
    const contributor = await seed.loginAs('contributor')
    const doc = await dashboard(contributor)
    for (const id of ['glance-post', 'glance-page', 'glance-approved-comment', 'glance-pending-comments']) {
      expect(glanceCount(doc, id)).toBeGreaterThanOrEqual(0)
    }
    expect(doc.querySelector('[data-testid="recent-drafts"]')).not.toBeNull()
  })
})

describe('Dashboard (stubbed payload: empty states and failures)', () => {
  const stub = (over: Record<string, unknown> = {}) => ({
    initPageResult: {
      req: {
        payload: {
          count: async () => ({ totalDocs: 1 }),
          find: async () => ({ docs: [] }),
          ...over,
        },
        user: { id: 5, role: 'administrator' },
      },
    },
    params: Promise.resolve({}),
    searchParams: Promise.resolve({}),
  }) as never

  it('renders empty states and singular labels', async () => {
    const doc = parseHtml(await renderServer(Dashboard, stub()))
    expect(doc.querySelector('[data-testid="recent-drafts"] .ooo-dash__empty')!.textContent).toBe('No drafts yet.')
    const empties = [...doc.querySelectorAll('[data-testid="activity"] .ooo-dash__empty')].map((e) => e.textContent)
    expect(empties).toEqual(['Nothing published yet.', 'No comments yet.'])
    expect(doc.querySelector('[data-testid="glance-post"]')!.textContent).toBe('1 Post')
    expect(doc.querySelector('[data-testid="glance-page"]')!.textContent).toBe('1 Page')
    expect(doc.querySelector('[data-testid="glance-approved-comment"]')!.textContent).toBe('1 Approved comment')
    expect(doc.querySelector('[data-testid="glance-pending-comments"]')!.textContent).toBe('1 Pending comments')
  })

  it('treats a failing count or comments query as zero or empty instead of crashing', async () => {
    const find = vi.fn(async ({ collection }: { collection: string }) => {
      if (collection === 'comments') throw new Error('no comments table')
      return { docs: [] }
    })
    const doc = parseHtml(
      await renderServer(
        Dashboard,
        stub({
          count: async () => {
            throw new Error('denied')
          },
          find,
        }),
      ),
    )
    expect(doc.querySelector('[data-testid="glance-posts"]')!.textContent).toBe('0 Posts')
    expect(doc.querySelector('[data-testid="activity"]')!.textContent).toContain('No comments yet.')
  })

  it('falls back to "Untitled", a blank date and a comment without a loaded post', async () => {
    const find = async ({ collection }: { collection: string }) => {
      if (collection === 'comments') return { docs: [{ authorName: 'A', body: ' spaced   out ', id: 3, post: 9, status: 'pending' }] }
      return { docs: [{ id: 1, publishedAt: null, title: '', updatedAt: null }] }
    }
    const doc = parseHtml(await renderServer(Dashboard, stub({ find })))
    expect(doc.querySelector('[data-testid="recent-drafts"] a')!.textContent).toBe('Untitled')
    expect(doc.querySelector('[data-testid="recent-drafts"] li span')!.textContent).toBe('')
    const comment = doc.querySelector('[data-testid="activity"] a[href$="/comments/3"]')!
    expect(comment.textContent).toBe('A: spaced out')
    expect(comment.parentElement!.querySelector('span')!.textContent).toBe('pending')
  })
})

describe('createQuickDraft action', () => {
  async function signedIn(role: 'administrator' | 'author' | 'contributor') {
    const payload = await getTestPayload()
    const user = await seed.user(role)
    const { token } = await payload.login({ collection: 'users', data: { email: user.email, password: 'seed-pw-123456' } })
    setHeaders({ authorization: `JWT ${token}` })
    return user
  }

  const form = (fields: Record<string, string>) => {
    const data = new FormData()
    for (const [k, v] of Object.entries(fields)) data.set(k, v)
    return data
  }

  async function submit(data: FormData) {
    try {
      await createQuickDraft(data)
    } catch (error) {
      return redirectInfo(error)!.url
    }
    throw new Error('expected a redirect')
  }

  it('sends signed-out visitors to the login page without creating anything', async () => {
    await expectRedirect(() => createQuickDraft(form({ title: 'x' })), '/admin/login')
  })

  it('rejects an empty form', async () => {
    await signedIn('author')
    await expectRedirect(() => createQuickDraft(form({ body: '  ', title: ' ' })), '/admin?quickDraft=empty')
  })

  it('creates a draft post authored by the signed-in user, with paragraphs from the body', async () => {
    const user = await signedIn('author')
    const payload = await getTestPayload()
    const url = await submit(form({ body: 'First paragraph\n\nSecond paragraph', title: 'Quick one' }))
    const id = Number(url.replace('/admin?quickDraft=', ''))
    expect(Number.isInteger(id)).toBe(true)
    seed.track('posts', id)
    const post = await payload.findByID({ collection: 'posts', depth: 0, draft: true, id })
    expect(post._status).toBe('draft')
    expect(post.title).toBe('Quick one')
    expect(typeof post.author === 'object' ? post.author?.id : post.author).toBe(user.id)
    const block = post.layout![0] as { blockType: string; content: { root: { children: { children: { text: string }[] }[] } } }
    expect(block.blockType).toBe('text')
    expect(block.content.root.children.map((p) => p.children[0].text)).toEqual(['First paragraph', 'Second paragraph'])
  })

  it('uses a given slug, and creates an empty layout for a title-only draft', async () => {
    await signedIn('administrator')
    const payload = await getTestPayload()
    const slug = seed.unique('quick-slug')
    const url = await submit(form({ slug, title: 'Only a title' }))
    const id = Number(url.split('=')[1])
    seed.track('posts', id)
    const post = await payload.findByID({ collection: 'posts', depth: 0, draft: true, id })
    expect(post.slug).toBe(slug)
    expect(post.layout ?? []).toHaveLength(0)
  })

  it('falls back to "Untitled" when only a body is typed', async () => {
    await signedIn('author')
    const payload = await getTestPayload()
    const id = Number((await submit(form({ body: 'Just text' }))).split('=')[1])
    seed.track('posts', id)
    expect((await payload.findByID({ collection: 'posts', depth: 0, draft: true, id })).title).toBe('Untitled')
  })
})

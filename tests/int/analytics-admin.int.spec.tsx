import '../helpers/nextMocks'

import React from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@payloadcms/ui', () => ({
  Gutter: ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={className}>{children}</div>,
  SetStepNav: () => null,
}))
vi.mock('@payloadcms/next/templates', () => ({
  DefaultTemplate: ({ children, viewType }: { children: React.ReactNode; viewType?: string }) => <div data-template={viewType}>{children}</div>,
}))

import { refreshAnalytics } from '@/admin/analytics/actions'
import { AnalyticsView } from '@/admin/analytics/AnalyticsView'
import { Dashboard } from '@/admin/dashboard/Dashboard'

import { expectRedirect, nextSpies, resetNextMocks, setHeaders } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'
import { parseHtml, renderServer } from '../helpers/render'

const seed = setupSeed()

beforeEach(resetNextMocks)
afterEach(() => vi.unstubAllEnvs())
beforeAll(async () => void (await seed.loginAs('administrator')))

async function props(user: unknown, search: Record<string, string> = {}) {
  const payload = await getTestPayload()
  return {
    initPageResult: { locale: undefined, permissions: {}, req: { i18n: {}, payload, user }, visibleEntities: {} },
    params: Promise.resolve({}),
    searchParams: Promise.resolve(search),
  } as never
}

describe('Analytics admin view (real Payload)', () => {
  it('sends anonymous visitors to the login page', async () => {
    await expectRedirect(async () => renderServer(AnalyticsView, await props(null)), '/admin/login?redirect=%2Fadmin%2Fanalytics')
  })

  it('refuses authors and contributors', async () => {
    for (const role of ['author', 'contributor'] as const) {
      const user = await seed.user(role)
      const doc = parseHtml(await renderServer(AnalyticsView, await props(user)))
      expect(doc.body.textContent).toContain('Only administrators and editors can see analytics.')
      expect(doc.querySelector('[data-widget]')).toBeNull()
    }
  })

  it('shows the setup state when no provider is configured', async () => {
    const admin = await seed.loginAs('administrator')
    const doc = parseHtml(await renderServer(AnalyticsView, await props(admin)))
    expect(doc.querySelector('[data-template="list"]')).not.toBeNull()
    expect(doc.querySelector('[data-testid="analytics-not-configured"]')).not.toBeNull()
  })

  it('renders demo widgets from real posts for an editor, honouring range and focus', async () => {
    vi.stubEnv('ANALYTICS_PROVIDER', 'demo')
    const editor = await seed.user('editor')
    const post = await seed.post({ author: editor.id })
    const doc = parseHtml(await renderServer(AnalyticsView, await props(editor, { post: String(post.id), range: '7d' })))
    expect(doc.querySelector('.ooo-an')?.getAttribute('data-provider')).toBe('demo')
    expect(doc.querySelector('.ooo-an-range__item--active')?.textContent).toBe('7 days')
    expect(doc.querySelectorAll('section[data-widget][data-status="ok"]').length).toBe(10)
    expect(doc.querySelector(`[data-widget="journeys"] .ooo-an-journey__focus a[href="/posts/${post.slug}"]`)).not.toBeNull()
    expect(doc.querySelector(`a[href="/admin/collections/posts/${post.id}"]`)).not.toBeNull()
  })

  it('adds an Analytics card to the dashboard for administrators', async () => {
    vi.stubEnv('ANALYTICS_PROVIDER', 'demo')
    const admin = await seed.loginAs('administrator')
    const doc = parseHtml(await renderServer(Dashboard, await props(admin)))
    expect(doc.querySelector('[data-testid="analytics-summary"]')).not.toBeNull()
    const author = await seed.user('author')
    const authorDoc = parseHtml(await renderServer(Dashboard, await props(author)))
    expect(authorDoc.querySelector('[data-testid="analytics-summary"]')).toBeNull()
  })
})

describe('refreshAnalytics action', () => {
  async function signIn(role: 'administrator' | 'author') {
    const payload = await getTestPayload()
    const user = await seed.user(role)
    const { token } = await payload.login({ collection: 'users', data: { email: user.email, password: 'seed-pw-123456' } })
    setHeaders({ authorization: `JWT ${token}` })
  }
  const form = (range?: string) => {
    const data = new FormData()
    if (range) data.set('range', range)
    return data
  }

  it('sends anonymous users to login', async () => {
    await expectRedirect(() => refreshAnalytics(form()), '/admin/login?redirect=%2Fadmin%2Fanalytics')
  })

  it('revalidates the analytics tag for admins and returns to the same range', async () => {
    await signIn('administrator')
    await expectRedirect(() => refreshAnalytics(form('90d')), '/admin/analytics?range=90d')
    expect(nextSpies.revalidateTag).toHaveBeenCalledWith('analytics', { expire: 0 })
  })

  it('does nothing for authors and ignores invalid ranges', async () => {
    await signIn('author')
    await expectRedirect(() => refreshAnalytics(form('bogus')), '/admin/analytics')
    expect(nextSpies.revalidateTag).not.toHaveBeenCalled()
  })
})

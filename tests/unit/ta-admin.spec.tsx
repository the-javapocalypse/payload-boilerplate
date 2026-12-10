import '../helpers/nextMocks'

import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@payloadcms/ui', () => ({
  Gutter: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className} data-gutter>
      {children}
    </div>
  ),
}))
vi.mock('@payloadcms/next/templates', () => ({
  DefaultTemplate: ({ children, user, viewType }: { children: React.ReactNode; user?: unknown; viewType?: string }) => (
    <div data-template data-user={user ? 'yes' : 'no'} data-view={viewType}>
      {children}
    </div>
  ),
}))
// ThemeActions is a client component with its own spec; here it is only a marker with its props.
vi.mock('@/admin/themes/ThemeActions', () => ({
  ThemeActions: (props: { active: boolean; hasAppearanceDefaults: boolean; name: string; slug: string }) => (
    <span data-actions={props.slug} data-active={String(props.active)} data-defaults={String(props.hasAppearanceDefaults)} />
  ),
}))

import { requireAdminUser } from '@/admin/requireUser'
import { ThemesRedirect } from '@/admin/themes/ThemesRedirect'
import { ThemesView } from '@/admin/themes/ThemesView'
import { NAV_GROUP_ORDER, groupRank, sortForNav, wordpressNavigation } from '@/admin/navigation'
import { parseQuickDraft } from '@/admin/dashboard/quickDraft'
import { manifests } from '@/themes/registry.manifests.generated'

import { expectRedirect, resetNextMocks } from '../helpers/nextMocks'
import { parseHtml, renderServer } from '../helpers/render'
import { fakeUser } from '../helpers/users'

beforeEach(resetNextMocks)

const viewProps = (user: unknown, extra: Record<string, unknown> = {}) =>
  ({
    initPageResult: {
      locale: undefined,
      permissions: {},
      req: { i18n: {}, payload: { config: { routes: { admin: '/admin' } }, findGlobal: async () => ({ activeTheme: 'ooo' }), ...extra }, user },
      visibleEntities: {},
    },
    params: {},
    searchParams: {},
  }) as never

describe('requireAdminUser', () => {
  it('returns the signed-in user', () => {
    const user = fakeUser('editor')
    expect(requireAdminUser(viewProps(user), '/admin')).toBe(user)
  })

  it('sends anonymous visitors to the login page and back to the view afterwards', async () => {
    await expectRedirect(() => requireAdminUser(viewProps(null), '/admin/themes'), '/admin/login?redirect=%2Fadmin%2Fthemes')
  })

  it('uses the configured admin route', async () => {
    const props = viewProps(null)
    ;(props as never as { initPageResult: { req: { payload: { config: { routes: { admin: string } } } } } }).initPageResult.req.payload.config.routes.admin = '/cms'
    await expectRedirect(() => requireAdminUser(props, '/cms?x=1'), '/cms/login?redirect=%2Fcms%3Fx%3D1')
  })
})

describe('ThemesRedirect', () => {
  it('always lands on the picker', async () => {
    await expectRedirect(() => ThemesRedirect(), '/admin/themes')
  })
})

describe('ThemesView', () => {
  it('redirects anonymous visitors to login', async () => {
    await expectRedirect(() => renderServer(ThemesView, viewProps(null)), '/admin/login?redirect=%2Fadmin%2Fthemes')
  })

  it('tells non-administrators they cannot manage themes and shows no cards', async () => {
    const findGlobal = vi.fn()
    const html = await renderServer(ThemesView, viewProps(fakeUser('editor'), { findGlobal }))
    const doc = parseHtml(html)
    expect(doc.querySelector('h1')!.textContent).toBe('Themes')
    expect(doc.body.textContent).toContain('Only administrators can manage themes.')
    expect(doc.querySelector('.themes-card')).toBeNull()
    expect(findGlobal).not.toHaveBeenCalled()
  })

  it('lists every installed theme for an administrator and marks the active one', async () => {
    const doc = parseHtml(await renderServer(ThemesView, viewProps(fakeUser('administrator'))))
    expect(doc.querySelector('[data-template]')!.getAttribute('data-view')).toBe('list')
    expect(doc.querySelector('[data-template]')!.getAttribute('data-user')).toBe('yes')
    const cards = [...doc.querySelectorAll('article.themes-card')]
    expect(cards.map((c) => c.getAttribute('data-theme-slug'))).toEqual(Object.keys(manifests))
    const active = cards.filter((c) => c.getAttribute('data-active') === 'true')
    expect(active.map((c) => c.getAttribute('data-theme-slug'))).toEqual(['ooo'])
    expect(active[0].className).toContain('themes-card--active')
    expect(active[0].querySelector('.themes-card__badge')!.textContent).toBe('Active')
    expect(doc.querySelectorAll('.themes-card__badge')).toHaveLength(1)

    const ooo = cards.find((c) => c.getAttribute('data-theme-slug') === 'ooo')!
    expect(ooo.querySelector('img')!.getAttribute('src')).toBe('/themes/ooo/screenshot.png')
    expect(ooo.querySelector('img')!.getAttribute('alt')).toBe('OOO screenshot')
    expect(ooo.querySelector('.themes-card__meta')!.textContent).toBe(`Version ${manifests.ooo.version} · Child of Base`)
    expect(ooo.querySelector('.themes-card__desc')!.textContent).toBe(manifests.ooo.description)
    expect(ooo.querySelector('[data-actions]')!.getAttribute('data-defaults')).toBe('true')
    const base = cards.find((c) => c.getAttribute('data-theme-slug') === 'base')!
    expect(base.querySelector('.themes-card__meta')!.textContent).toBe(`Version ${manifests.base.version}`)
  })

  it('falls back to the default theme when none is stored', async () => {
    const doc = parseHtml(await renderServer(ThemesView, viewProps(fakeUser('administrator'), { findGlobal: async () => ({ activeTheme: null }) })))
    expect(doc.querySelector('article[data-active="true"]')!.getAttribute('data-theme-slug')).toBe('twentyfive')
  })
})

describe('wordpressNavigation plugin', () => {
  const collection = (slug: string, group?: string) => ({ admin: group ? { group } : {}, fields: [], labels: { plural: slug, singular: slug }, slug })

  it('assigns groups by slug, relabels globals and orders everything like WordPress', async () => {
    const out = await wordpressNavigation({
      collections: [collection('users', 'Whatever'), collection('redirects'), collection('custom', 'Mystery'), collection('media'), collection('posts'), collection('comments')],
      globals: [
        { fields: [], slug: 'site-settings' },
        { admin: { description: 'keep' }, fields: [], slug: 'appearance-settings' },
        { fields: [], slug: 'themes' },
        { fields: [], slug: 'other-global' },
      ],
    } as never)
    expect(out.collections!.map((c) => c.slug)).toEqual(['posts', 'media', 'comments', 'custom', 'users', 'redirects'])
    expect(Object.fromEntries(out.collections!.map((c) => [c.slug, c.admin?.group]))).toMatchObject({
      comments: 'Comments',
      custom: 'Mystery',
      media: 'Media',
      posts: 'Posts',
      redirects: 'Settings',
      users: 'Users',
    })
    expect(out.globals!.map((g) => g.slug)).toEqual(['themes', 'appearance-settings', 'other-global', 'site-settings'])
    const globals = Object.fromEntries(out.globals!.map((g) => [g.slug, g]))
    expect(globals.themes.label).toBe('Themes')
    expect(globals.themes.admin?.group).toBe('Appearance')
    expect(globals['appearance-settings'].label).toBe('Customize')
    expect(globals['appearance-settings'].admin?.description).toBe('keep')
    expect(globals['site-settings'].admin?.group).toBe('Settings')
    expect(globals['site-settings'].label).toBeUndefined()
    expect(globals['other-global'].admin).toBeUndefined()
  })

  it('does not fail without collections or globals', async () => {
    const out = await wordpressNavigation({} as never)
    expect(out.collections).toEqual([])
    expect(out.globals).toEqual([])
  })

  it('keeps unlisted slugs in their original relative order after listed ones', () => {
    const items = [
      { admin: { group: 'Posts' }, slug: 'z-unlisted' },
      { admin: { group: 'Posts' }, slug: 'a-unlisted' },
      { admin: { group: 'Posts' }, slug: 'tags' },
      { slug: 'no-admin' },
    ]
    expect(sortForNav(items, [{ group: 'Posts', slug: 'tags' }]).map((i) => i.slug)).toEqual(['tags', 'z-unlisted', 'a-unlisted', 'no-admin'])
  })

  it('ranks groups, with missing and false groups just before Users', () => {
    expect(groupRank('Posts')).toBe(0)
    expect(groupRank(undefined)).toBe(NAV_GROUP_ORDER.indexOf('Users') - 0.5)
    expect(groupRank(false)).toBe(NAV_GROUP_ORDER.indexOf('Users') - 0.5)
  })
})

describe('parseQuickDraft edge cases', () => {
  it('ignores non-string fields and adds an optional slug', () => {
    const form = new FormData()
    form.set('title', new Blob(['x']) as never)
    expect(parseQuickDraft(form)).toBeNull()
    form.set('body', 'Text')
    form.set('slug', ' my-slug ')
    expect(parseQuickDraft(form)).toEqual({ body: 'Text', slug: 'my-slug', title: 'Untitled' })
  })
})

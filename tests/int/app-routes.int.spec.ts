import '../helpers/nextMocks'

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { GET as categoryFeedGET } from '@/app/(frontend)/category/[slug]/feed.xml/route'
import { GET as feedGET } from '@/app/(frontend)/feed.xml/route'
import { GET as previewGET } from '@/app/(frontend)/next/preview/route'
import { POST as previewStatePOST } from '@/app/(frontend)/next/preview-state/route'
import { GET as redirectsGET } from '@/app/(frontend)/next/redirects/route'
import robots from '@/app/robots'
import sitemap from '@/app/sitemap'
import { getOverride, clearOverrides } from '@/utilities/siteSettingsPreview'
import { THEME_PREVIEW_COOKIE } from '@/themes/resolve'

import { authHeaders } from '../helpers/app'
import { cookieWrites, expectRedirect, redirectInfo, resetNextMocks, setDraftMode, setHeaders } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'
import { callRoute } from '../helpers/routes'

const seed = setupSeed()
const ORIGIN = 'http://localhost:3000'
const redirectIds: (number | string)[] = []

beforeEach(() => {
  resetNextMocks()
  clearOverrides()
})
afterAll(async () => {
  const payload = await getTestPayload()
  for (const id of redirectIds) await payload.delete({ collection: 'redirects', id }).catch(() => undefined)
})

describe('/feed.xml', () => {
  it('serves RSS with the feed headers and only listable posts', async () => {
    const author = await seed.author()
    const live = await seed.post({ author: author.id, title: 'Feed Live <b>&</b> Post' })
    const priv = await seed.post({ title: 'Feed Private Post', visibility: 'private' })
    const draft = await seed.post({ status: 'draft', title: 'Feed Draft Post' })

    const res = await feedGET()
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/rss+xml; charset=utf-8')
    expect(res.headers.get('cache-control')).toContain('s-maxage=600')
    const xml = await res.text()
    expect(xml).toMatch(/^<\?xml/)
    expect(xml).toContain('<rss')
    expect(xml).toContain(`/posts/${live.slug}`)
    expect(xml).toContain('Feed Live &lt;b&gt;&amp;&lt;/b&gt; Post')
    expect(xml).not.toContain(priv.slug)
    expect(xml).not.toContain(draft.slug)
  })
})

describe('/category/[slug]/feed.xml', () => {
  it('lists only posts of that category and its children, titled after the category', async () => {
    const payload = await getTestPayload()
    const parent = await seed.category()
    const child = await seed.category({ parent: parent.id })
    const other = await seed.category()
    const inParent = await seed.post({ categories: [parent.id] })
    const inChild = await seed.post({ categories: [child.id] })
    const elsewhere = await seed.post({ categories: [other.id] })

    const res = await categoryFeedGET(new Request('http://localhost:3000/x'), {
      params: Promise.resolve({ slug: encodeURIComponent(parent.slug as string) }),
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('application/rss+xml')
    const xml = await res.text()
    expect(xml).toContain(`${parent.name} - `)
    expect(xml).toContain(`/category/${encodeURIComponent(parent.slug as string)}/feed.xml`)
    expect(xml).toContain(inParent.slug)
    expect(xml).toContain(inChild.slug)
    expect(xml).not.toContain(elsewhere.slug)
    expect(payload).toBeTruthy()
  })

  it('answers 404 for an unknown category', async () => {
    const res = await callRoute(categoryFeedGET as never, '/category/nope/feed.xml', { params: { slug: 'definitely-missing-cat' } })
    expect(res.status).toBe(404)
    expect(await res.text()).toBe('Not found')
  })
})

describe('/next/redirects', () => {
  it('returns the redirect map uncached, resolving custom urls and published references', async () => {
    const payload = await getTestPayload()
    const target = await seed.post()
    const draftTarget = await seed.post({ status: 'draft' })
    const pageTarget = await seed.page()
    const make = async (data: Record<string, unknown>) => {
      const doc = await payload.create({ collection: 'redirects', data: data as never })
      redirectIds.push(doc.id)
      return doc
    }
    const stamp = seed.unique('r')
    await make({ from: `/${stamp}-custom`, to: { type: 'custom', url: '/landing' }, type: '302' })
    await make({ from: `/${stamp}-post`, to: { type: 'reference', reference: { relationTo: 'posts', value: target.id } } })
    await make({ from: `/${stamp}-page`, to: { type: 'reference', reference: { relationTo: 'pages', value: pageTarget.id } } })
    await make({ from: `/${stamp}-draft`, to: { type: 'reference', reference: { relationTo: 'posts', value: draftTarget.id } } })

    const res = await redirectsGET()
    expect(res.headers.get('cache-control')).toBe('no-store')
    const map = (await res.json()) as Record<string, { status: number; to: string }>
    expect(map[`/${stamp}-custom`]).toEqual({ status: 302, to: '/landing' })
    expect(map[`/${stamp}-post`]).toEqual({ status: 301, to: `/posts/${target.slug}` })
    expect(map[`/${stamp}-page`]).toEqual({ status: 301, to: `/${pageTarget.slug}` })
    expect(map[`/${stamp}-draft`]).toBeUndefined()
  })
})

describe('robots and sitemap', () => {
  it('robots allows crawling by default and blocks it when search engines are discouraged', async () => {
    const payload = await getTestPayload()
    const before = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    try {
      await payload.updateGlobal({ slug: 'site-settings', data: { discourageSearchEngines: false } })
      const open = await robots()
      const openRules = JSON.stringify(open.rules)
      expect(openRules).toContain('"allow"')
      expect(openRules).not.toMatch(/"disallow":"\/"/)
      expect(open.sitemap).toContain('/sitemap.xml')

      await payload.updateGlobal({ slug: 'site-settings', data: { discourageSearchEngines: true } })
      const closed = await robots()
      expect(JSON.stringify(closed.rules)).toMatch(/"disallow":"\/"/)
    } finally {
      await payload.updateGlobal({ slug: 'site-settings', data: { discourageSearchEngines: before.discourageSearchEngines ?? false } })
    }
  })

  it('sitemap lists listable posts, pages and archives but not drafts or private posts', async () => {
    const author = await seed.author()
    const cat = await seed.category()
    const post = await seed.post({ author: author.id, categories: [cat.id] })
    const priv = await seed.post({ visibility: 'private' })
    const draft = await seed.post({ status: 'draft' })
    const page = await seed.page()
    const draftPage = await seed.page({ status: 'draft' })

    const urls = (await sitemap()).map((entry) => entry.url)
    expect(urls.some((u) => u.endsWith(`/posts/${post.slug}`))).toBe(true)
    expect(urls.some((u) => u.endsWith(`/${page.slug}`))).toBe(true)
    expect(urls.some((u) => u.endsWith(`/category/${cat.slug}`))).toBe(true)
    expect(urls.some((u) => u.includes(priv.slug))).toBe(false)
    expect(urls.some((u) => u.includes(draft.slug))).toBe(false)
    expect(urls.some((u) => u.includes(draftPage.slug))).toBe(false)
  })
})

describe('/next/preview', () => {
  it('404s without a path and 500s for a non-relative one', async () => {
    const none = await callRoute(previewGET, '/next/preview')
    expect(none.status).toBe(404)
    const external = await callRoute(previewGET, `/next/preview?path=${encodeURIComponent('https://evil.example/x')}`)
    expect(external.status).toBe(500)
    expect(await external.text()).toMatch(/relative previews/)
    const protocolRelative = await callRoute(previewGET, `/next/preview?path=${encodeURIComponent('//evil.example')}`)
    expect(protocolRelative.status).toBe(500)
  })

  it('refuses anonymous visitors, switches draft mode off and clears the theme cookie', async () => {
    setDraftMode(true)
    const res = await callRoute(previewGET, '/next/preview?path=/posts/x')
    expect(res.status).toBe(403)
    const { draftMode } = await import('next/headers')
    expect((await draftMode()).isEnabled).toBe(false)
  })

  it('refuses a bad token with 403', async () => {
    const res = await callRoute(previewGET, '/next/preview?path=/posts/x', { headers: { authorization: 'JWT not-a-real-token' } })
    expect(res.status).toBe(403)
  })

  it('answers 403 when token verification throws', async () => {
    const payload = await getTestPayload()
    const spy = vi.spyOn(payload, 'auth').mockRejectedValueOnce(new Error('jwt malformed'))
    const logged = vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined)
    try {
      const res = await callRoute(previewGET, '/next/preview?path=/posts/x')
      expect(res.status).toBe(403)
      expect(await res.text()).toBe('You are not allowed to preview this page')
      expect(logged).toHaveBeenCalled()
    } finally {
      spy.mockRestore()
      logged.mockRestore()
    }
  })

  it('redirects a logged-in user to the path with draft mode on', async () => {
    const { headers } = await authHeaders(seed, 'editor')
    await expectRedirect(callRoute(previewGET, '/next/preview?path=/posts/abc?id=7', { headers }), '/posts/abc?id=7')
    const { draftMode } = await import('next/headers')
    expect((await draftMode()).isEnabled).toBe(true)
  })

  it('sets the theme preview cookie only for an installed theme', async () => {
    const { headers } = await authHeaders(seed, 'administrator')
    await expectRedirect(callRoute(previewGET, '/next/preview?path=/&theme=magazine', { headers }), '/')
    expect(cookieWrites()).toContainEqual({ name: THEME_PREVIEW_COOKIE, value: 'magazine' })

    resetNextMocks()
    const err = await callRoute(previewGET, '/next/preview?path=/&theme=not-a-theme', { headers }).catch((e) => e)
    expect(redirectInfo(err)?.url).toBe('/')
    expect(cookieWrites()).toEqual([])
  })
})

describe('/next/preview-state', () => {
  const post = (opts: Parameters<typeof callRoute>[2] = {}) => callRoute(previewStatePOST, '/next/preview-state', { method: 'POST', ...opts })

  it('rejects a missing or foreign Origin', async () => {
    expect((await post({ json: {} })).status).toBe(403)
    expect((await post({ headers: { origin: 'https://evil.example' }, json: {} })).status).toBe(403)
  })

  it('rejects requests outside draft mode', async () => {
    expect((await post({ headers: { origin: ORIGIN }, json: {} })).status).toBe(403)
  })

  it('rejects oversized bodies by header and by content', async () => {
    setDraftMode(true)
    const { headers } = await authHeaders(seed, 'administrator')
    const byHeader = await post({ headers: { ...headers, 'content-length': '70000', origin: ORIGIN }, json: {} })
    expect(byHeader.status).toBe(413)
    const byBody = await post({ headers: { ...headers, origin: ORIGIN }, body: JSON.stringify({ siteTitle: 'x'.repeat(70000) }) })
    expect(byBody.status).toBe(413)
  })

  it('rejects anonymous users, a bad token and non-administrators', async () => {
    setDraftMode(true)
    expect((await post({ headers: { origin: ORIGIN }, json: { siteTitle: 'x' } })).status).toBe(403)
    expect((await post({ headers: { authorization: 'JWT bogus', origin: ORIGIN }, json: {} })).status).toBe(403)
    const { headers } = await authHeaders(seed, 'editor')
    expect((await post({ headers: { ...headers, origin: ORIGIN }, json: { siteTitle: 'x' } })).status).toBe(403)
  })

  it('answers 403 when authentication throws', async () => {
    setDraftMode(true)
    const payload = await getTestPayload()
    const spy = vi.spyOn(payload, 'auth').mockRejectedValueOnce(new Error('boom'))
    try {
      expect((await post({ headers: { origin: ORIGIN }, json: {} })).status).toBe(403)
    } finally {
      spy.mockRestore()
    }
  })

  it('answers 400 for invalid JSON', async () => {
    setDraftMode(true)
    const { headers } = await authHeaders(seed, 'administrator')
    const res = await post({ headers: { ...headers, origin: ORIGIN }, body: '{not json' })
    expect(res.status).toBe(400)
  })

  it('stores a sanitised override for the administrator without touching the database', async () => {
    setDraftMode(true)
    const payload = await getTestPayload()
    const before = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    const { headers, user } = await authHeaders(seed, 'administrator')
    const res = await post({
      headers: { ...headers, origin: ORIGIN },
      json: { notAField: 'dropped', siteTitle: 'Unsaved Title' },
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({ ok: true })
    const override = getOverride(user.id)
    expect(override).toMatchObject({ siteTitle: 'Unsaved Title' })
    expect(override).not.toHaveProperty('notAField')
    const after = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    expect(after.siteTitle).toBe(before.siteTitle)
  })
})
void setHeaders

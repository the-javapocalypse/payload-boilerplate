import '../helpers/nextMocks'
import '../helpers/frontend'

import * as nextHeaders from 'next/headers'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { getAdminBarUser } from '@/frontend/AdminBar'
import { findAuthor, findCategoryTree, findTag, searchContent, searchTerms, taxonomyWhere } from '@/frontend/data/archives'
import { isDraftRequest, loadChrome, logoFrom, textValue } from '@/frontend/data/chrome'
import { loadComments } from '@/frontend/data/comments'
import { getCurrentUser } from '@/frontend/data/currentUser'
import { findPageById, firstSearchParam, resolvePage } from '@/frontend/data/pages'
import {
  DEFAULT_POSTS_PER_PAGE,
  isLoggedIn,
  loadPostsIndex,
  postsPerPage,
  queryPosts,
  readingTime,
  resolvePost,
} from '@/frontend/data/posts'
import { loadThemeTokens } from '@/frontend/data/themeTokens'
import { dateRouteTarget } from '@/frontend/dateArchiveTarget'
import { clearOverrides, setOverride } from '@/utilities/siteSettingsPreview'

import { patchSettings, signInAs } from '../helpers/frontend'
import { resetNextMocks, setDraftMode } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'

const seed = setupSeed()

// The first Payload start (connect, indexes, onInit seed) can take more than a test's 5 s on a CI runner.
beforeAll(async () => {
  await getTestPayload()
}, 60_000)

beforeEach(() => {
  resetNextMocks()
  clearOverrides()
})

const lexical = (text: string) => ({
  root: {
    children: [{ children: [{ detail: 0, format: 0, mode: 'normal', style: '', text, type: 'text', version: 1 }], direction: 'ltr', format: '', indent: 0, type: 'paragraph', version: 1 }],
    direction: 'ltr',
    format: '',
    indent: 0,
    type: 'root',
    version: 1,
  },
})

describe('chrome helpers', () => {
  it('logoFrom keeps only an object with a url', () => {
    expect(logoFrom(null)).toBeNull()
    expect(logoFrom(5)).toBeNull()
    expect(logoFrom({ alt: 'x' })).toBeNull()
    expect(logoFrom({ url: '' })).toBeNull()
    expect(logoFrom({ url: 4 })).toBeNull()
    expect(logoFrom({ url: '/a.png' })).toEqual({ alt: '', url: '/a.png' })
    expect(logoFrom({ alt: 'Logo', url: '/a.png' })).toEqual({ alt: 'Logo', url: '/a.png' })
    expect(logoFrom({ alt: 3, url: '/a.png' })).toEqual({ alt: '', url: '/a.png' })
  })

  it('textValue falls back for blanks and non-strings', () => {
    expect(textValue('  hi ')).toBe('  hi ')
    expect(textValue('   ', 'fb')).toBe('fb')
    expect(textValue(undefined, 'fb')).toBe('fb')
    expect(textValue(3)).toBe('')
  })

  it('isDraftRequest follows draft mode', async () => {
    expect(await isDraftRequest()).toBe(false)
    setDraftMode(true)
    expect(await isDraftRequest()).toBe(true)
  })

  it('isDraftRequest is false outside a request scope (draftMode throws)', async () => {
    setDraftMode(true)
    const spy = vi.spyOn(nextHeaders, 'draftMode').mockRejectedValueOnce(new Error('outside a request scope'))
    try {
      expect(await isDraftRequest()).toBe(false)
    } finally {
      spy.mockRestore()
    }
  })
})

describe('loadChrome', () => {
  it('shapes saved site settings for the layout', async () => {
    const restore = await patchSettings({
      footerText: 'Footer words',
      language: 'fr',
      showAdminLink: false,
      showTaglineInHeader: true,
      siteTitle: 'Chrome Title',
      tagline: 'A tagline',
    })
    try {
      const { chrome, payload, settings } = await loadChrome()
      expect(payload.config.routes.admin).toBe(chrome.adminPath)
      expect(chrome).toMatchObject({
        footerText: 'Footer words',
        language: 'fr',
        showAdminLink: false,
        showTaglineInHeader: true,
        siteTitle: 'Chrome Title',
        tagline: 'A tagline',
      })
      expect(chrome.headerMenu).toBeTruthy()
      expect(chrome.footerMenu).toBeTruthy()
      expect(settings.siteTitle).toBe('Chrome Title')
    } finally {
      await restore()
    }
  })

  it('ignores an unsaved override outside draft mode', async () => {
    const user = await seed.user('administrator')
    await signInAs(user)
    setOverride(user.id, { siteTitle: 'Unsaved' })
    const { chrome } = await loadChrome()
    expect(chrome.siteTitle).not.toBe('Unsaved')
  })

  it('lays the signed-in user unsaved edits over the settings in draft mode only', async () => {
    const user = await seed.user('administrator')
    const media = await seed.media()
    const page = await seed.page()
    await signInAs(user)
    setDraftMode(true)
    setOverride(user.id, { homepage: page.id, logo: media.id, postsPage: null, siteIcon: '64f0000000000000000fffff', siteTitle: 'Unsaved Title' })
    const { chrome, settings } = await loadChrome()
    expect(chrome.siteTitle).toBe('Unsaved Title')
    expect(chrome.logo?.url).toBe(media.url)
    expect((settings.homepage as { id: string }).id).toBe(page.id)
    expect(settings.postsPage).toBeNull()
    // an id that no longer exists resolves to null instead of throwing
    expect(settings.siteIcon).toBeNull()
  })

  it('draft mode without a signed-in user shows saved settings', async () => {
    setDraftMode(true)
    const { settings } = await loadChrome()
    expect(settings).toBeTruthy()
  })
})

describe('getCurrentUser / AdminBar user', () => {
  it('is null without credentials and the user with a valid token', async () => {
    expect(await getCurrentUser()).toBeNull()
    expect(await isLoggedIn()).toBe(false)
    const user = await seed.user('editor')
    await signInAs(user)
    expect((await getCurrentUser())?.id).toBe(user.id)
    expect(await isLoggedIn()).toBe(true)
  })

  it('treats an auth failure as logged out', async () => {
    const payload = await getTestPayload()
    const spy = vi.spyOn(payload, 'auth').mockRejectedValueOnce(new Error('db down'))
    try {
      expect(await getCurrentUser()).toBeNull()
    } finally {
      spy.mockRestore()
    }
  })

  it('treats a garbage token as logged out', async () => {
    const { setCookies, setHeaders } = await import('../helpers/nextMocks')
    setCookies({ 'payload-token': 'nope' })
    setHeaders({ cookie: 'payload-token=nope', origin: 'http://localhost:3000' })
    expect(await getCurrentUser()).toBeNull()
  })

  it('getAdminBarUser: null for anonymous, name for signed-in users', async () => {
    const payload = await getTestPayload()
    expect(await getAdminBarUser(payload)).toBeNull()

    const named = await seed.user('editor', { displayName: 'Ed Itor' })
    await signInAs(named)
    expect(await getAdminBarUser(payload)).toEqual({ id: named.id, name: 'Ed Itor' })

    // a hook derives displayName from the email when it is left blank
    const unnamed = await seed.user('author', { displayName: '  ' })
    await signInAs(unnamed)
    expect(await getAdminBarUser(payload)).toEqual({ id: unnamed.id, name: unnamed.email.split('@')[0] })
  })

  it('getAdminBarUser: cookie present but invalid gives null', async () => {
    const { setCookies, setHeaders } = await import('../helpers/nextMocks')
    const payload = await getTestPayload()
    setCookies({ 'payload-token': 'bad' })
    setHeaders({ cookie: 'payload-token=bad', origin: 'http://localhost:3000' })
    expect(await getAdminBarUser(payload)).toBeNull()
  })
})

describe('themeTokens', () => {
  it('returns html attributes and the appearance global (cached and draft paths)', async () => {
    const cached = await loadThemeTokens()
    expect(cached.appearance).toBeTruthy()
    expect(typeof cached.htmlAttributes).toBe('object')
    expect(typeof cached.lightPaletteIsDark).toBe('boolean')
    setDraftMode(true)
    const draft = await loadThemeTokens()
    expect(draft.htmlAttributes).toEqual(cached.htmlAttributes)
  })
})

describe('pages loader', () => {
  it('firstSearchParam accepts 24-char hex object ids only', () => {
    const a = '64f0000000000000000000a1'
    const b = '64f0000000000000000000b2'
    expect(firstSearchParam(a)).toBe(a)
    expect(firstSearchParam([a, b])).toBe(a)
    expect(firstSearchParam('12')).toBeNull()
    expect(firstSearchParam('7a')).toBeNull()
    expect(firstSearchParam('')).toBeNull()
    expect(firstSearchParam(undefined)).toBeNull()
  })

  it('resolves published pages by nested path, hides drafts from visitors', async () => {
    const payload = await getTestPayload()
    const parent = await seed.page()
    const child = await seed.page({ parent: parent.id })
    const draft = await seed.page({ status: 'draft' })

    expect((await resolvePage(`/${parent.slug}`, null, payload, false))?.id).toBe(parent.id)
    expect((await resolvePage(`/${parent.slug}/${child.slug}`, null, payload, false))?.id).toBe(child.id)
    // wrong parent path for a known slug
    expect(await resolvePage(`/nope/${child.slug}`, null, payload, false)).toBeUndefined()
    expect(await resolvePage(`/${draft.slug}`, null, payload, false)).toBeUndefined()
    expect(await resolvePage('/', null, payload, false)).toBeUndefined()
    // drafts are visible in draft mode, and an id finds an unsaved page
    expect((await resolvePage(`/${draft.slug}`, null, payload, true))?.id).toBe(draft.id)
    expect((await resolvePage('/not-yet-saved', String(draft.id), payload, true))?.id).toBe(draft.id)
    // the id fallback is draft-only
    expect(await resolvePage('/not-yet-saved', String(draft.id), payload, false)).toBeUndefined()
  })

  it('findPageById respects draft status', async () => {
    const payload = await getTestPayload()
    const live = await seed.page()
    const draft = await seed.page({ status: 'draft' })
    expect((await findPageById(live.id, payload, false))?.id).toBe(live.id)
    expect(await findPageById(draft.id, payload, false)).toBeUndefined()
    expect((await findPageById(String(draft.id), payload, true))?.id).toBe(draft.id)
  })
})

describe('posts loader', () => {
  it('postsPerPage falls back for invalid values and floors decimals', () => {
    expect(postsPerPage({ postsPerPage: 5 })).toBe(5)
    expect(postsPerPage({ postsPerPage: 5.9 })).toBe(5)
    expect(postsPerPage({ postsPerPage: 0 })).toBe(DEFAULT_POSTS_PER_PAGE)
    expect(postsPerPage({ postsPerPage: undefined })).toBe(DEFAULT_POSTS_PER_PAGE)
  })

  it('queryPosts hides private posts and drafts from visitors but not from a viewer', async () => {
    const payload = await getTestPayload()
    const cat = await seed.category()
    const pub = await seed.post({ categories: [cat.id] })
    const priv = await seed.post({ categories: [cat.id], visibility: 'private' })
    const pw = await seed.post({ categories: [cat.id], password: 'pw', visibility: 'password' })
    const draft = await seed.post({ categories: [cat.id], status: 'draft' })
    const where = taxonomyWhere.category([cat.id])

    const anon = await queryPosts({ payload, where })
    const slugs = anon.docs.map((p) => p.slug)
    expect(slugs).toContain(pub.slug)
    expect(slugs).toContain(pw.slug)
    expect(slugs).not.toContain(priv.slug)
    expect(slugs).not.toContain(draft.slug)

    const viewer = await queryPosts({ payload, user: { id: '1' }, where })
    expect(viewer.docs.map((p) => p.slug)).toContain(priv.slug)
    expect(viewer.totalDocs).toBe(3)
  })

  it('queryPosts paginates', async () => {
    const payload = await getTestPayload()
    const cat = await seed.category()
    for (let i = 0; i < 3; i += 1) await seed.post({ categories: [cat.id] })
    const where = taxonomyWhere.category([cat.id])
    const first = await queryPosts({ limit: 2, page: 1, payload, where })
    const second = await queryPosts({ limit: 2, page: 2, payload, where })
    expect(first).toMatchObject({ page: 1, totalDocs: 3, totalPages: 2 })
    expect(first.docs).toHaveLength(2)
    expect(second.docs).toHaveLength(1)
  })

  it('loadPostsIndex puts sticky posts first on page 1', async () => {
    const payload = await getTestPayload()
    const settings = await patchSettings({ postsPerPage: 100 })
    try {
      const older = await seed.post({ publishedAt: '2001-01-01T00:00:00.000Z', sticky: true })
      const newer = await seed.post({ publishedAt: '2099-01-01T00:00:00.000Z' })
      const site = await payload.findGlobal({ slug: 'site-settings' })
      const result = await loadPostsIndex({ payload, settings: site })
      const slugs = result.docs.map((p) => p.slug)
      expect(slugs.indexOf(older.slug as string)).toBeGreaterThanOrEqual(0)
      expect(slugs.indexOf(older.slug as string)).toBeLessThan(slugs.indexOf(newer.slug as string))
      const stickyIdx = result.docs.findIndex((p) => !p.sticky)
      expect(result.docs.slice(0, stickyIdx).every((p) => p.sticky)).toBe(true)
    } finally {
      await settings()
    }
  })

  it('readingTime counts text blocks, falls back to content, and is null when empty', async () => {
    const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ')
    const block = (text: string) => ({ blockType: 'text', content: lexical(text) })
    expect(readingTime({ layout: [block(words(450))] } as never)).toBe('2 min')
    expect(readingTime({ layout: [block('hi'), { blockType: 'divider' }] } as never)).toBe('1 min')
    expect(readingTime({ content: lexical(words(10)), layout: [] } as never)).toBe('1 min')
    expect(readingTime({ layout: [{ blockType: 'text', content: null }] } as never)).toBeNull()
    expect(readingTime({} as never)).toBeNull()
  })

  it('resolvePost: visitors get published public posts, signed-in users also private, drafts need draft mode', async () => {
    const payload = await getTestPayload()
    const pub = await seed.post()
    const priv = await seed.post({ visibility: 'private' })
    const draft = await seed.post({ status: 'draft' })
    const slug = (p: { slug?: string | null }) => p.slug as string

    expect((await resolvePost(slug(pub), null, payload, false, false))?.id).toBe(pub.id)
    expect(await resolvePost(slug(priv), null, payload, false, false)).toBeUndefined()
    expect((await resolvePost(slug(priv), null, payload, false, true))?.id).toBe(priv.id)
    expect(await resolvePost(slug(draft), null, payload, false, true)).toBeUndefined()
    expect((await resolvePost(slug(draft), null, payload, true, false))?.id).toBe(draft.id)
    // unsaved draft: falls back to ?id=
    expect((await resolvePost('unsaved', String(draft.id), payload, true, false))?.id).toBe(draft.id)
    expect(await resolvePost('unsaved', null, payload, true, false)).toBeUndefined()
    expect(await resolvePost('unsaved', String(draft.id), payload, false, false)).toBeUndefined()
  })
})

describe('archives loader', () => {
  it('findCategoryTree returns the category with all descendants', async () => {
    const payload = await getTestPayload()
    const root = await seed.category()
    const child = await seed.category({ parent: root.id })
    const grand = await seed.category({ parent: child.id })
    const tree = await findCategoryTree(payload, root.slug as string)
    expect(tree?.category.id).toBe(root.id)
    expect([...(tree?.ids ?? [])].sort()).toEqual([root.id, child.id, grand.id].sort())
    expect(await findCategoryTree(payload, 'no-such-category-xyz')).toBeNull()
  })

  it('findTag and findAuthor expose only public data', async () => {
    const payload = await getTestPayload()
    const tag = await seed.tag()
    expect((await findTag(payload, tag.slug as string))?.id).toBe(tag.id)
    expect(await findTag(payload, 'no-such-tag-xyz')).toBeNull()

    const author = await seed.author({ bio: '  About me  ', displayName: 'Jane Writer' })
    const found = await findAuthor(payload, author.slug as string)
    expect(found).toEqual({ avatar: null, bio: 'About me', id: author.id, name: 'Jane Writer', slug: author.slug })
    expect(found).not.toHaveProperty('email')
    expect(await findAuthor(payload, 'no-such-author-xyz')).toBeNull()

    const plain = await seed.author({ displayName: '' })
    const f2 = await findAuthor(payload, plain.slug as string)
    expect(f2?.name).toBe(plain.slug)
    expect(f2?.bio).toBeNull()
  })

  it('taxonomyWhere builds filters', () => {
    expect(taxonomyWhere.author('3')).toEqual({ author: { equals: '3' } })
    expect(taxonomyWhere.tag('4')).toEqual({ tags: { equals: '4' } })
    const w = taxonomyWhere.date(new Date('2026-01-01T00:00:00Z'), new Date('2026-02-01T00:00:00Z')) as { and: unknown[] }
    expect(w.and).toHaveLength(2)
  })

  it('searchTerms trims, splits and caps at six', () => {
    expect(searchTerms('  a  b ')).toEqual(['a', 'b'])
    expect(searchTerms('')).toEqual([])
    expect(searchTerms('1 2 3 4 5 6 7 8')).toHaveLength(6)
  })

  it('searchContent merges posts and pages, hides private/protected data, paginates', async () => {
    const payload = await getTestPayload()
    const word = seed.unique('zebraquux').replace(/-/g, '')
    const post = await seed.post({ excerpt: `About ${word}`, title: `${word} post`, publishedAt: '2030-01-01T00:00:00.000Z' })
    const priv = await seed.post({ title: `${word} private`, visibility: 'private' })
    const pw = await seed.post({ excerpt: 'secret excerpt', password: 'pw', title: `${word} locked`, visibility: 'password' })
    const page = await seed.page({ meta: { description: `desc ${word}` }, title: `${word} page` })
    await seed.page({ status: 'draft', title: `${word} draft page` })

    expect(await searchContent({ limit: 10, payload, query: '   ' })).toEqual({ page: 1, results: [], totalDocs: 0, totalPages: 0 })

    const result = await searchContent({ limit: 10, payload, query: word })
    const ids = result.results.map((r) => r.id)
    expect(ids).toContain(`post-${post.id}`)
    expect(ids).toContain(`post-${pw.id}`)
    expect(ids).toContain(`page-${page.id}`)
    expect(ids).not.toContain(`post-${priv.id}`)
    expect(result.totalDocs).toBe(3)
    const locked = result.results.find((r) => r.id === `post-${pw.id}`)
    expect(locked).toMatchObject({ excerpt: null, protected: true })
    expect(result.results.find((r) => r.id === `page-${page.id}`)).toMatchObject({ excerpt: `desc ${word}`, href: `/${page.slug}`, type: 'page' })
    expect(result.results.find((r) => r.id === `post-${post.id}`)).toMatchObject({ href: `/posts/${post.slug}`, type: 'post' })

    // multiple terms are ANDed
    expect((await searchContent({ limit: 10, payload, query: `${word} nomatchterm` })).totalDocs).toBe(0)
    // signed-in viewers also find private posts
    const viewer = await searchContent({ limit: 10, payload, query: word, user: { id: '1' } })
    expect(viewer.results.map((r) => r.id)).toContain(`post-${priv.id}`)
    // pagination
    const p2 = await searchContent({ limit: 2, page: 2, payload, query: word })
    expect(p2).toMatchObject({ page: 2, totalDocs: 3, totalPages: 2 })
    expect(p2.results).toHaveLength(1)
  })
})

describe('comments loader', () => {
  it('returns null when comments are off globally or for the post, else a threaded, public-only tree', async () => {
    const payload = await getTestPayload()
    const settings = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    const post = await seed.post({ publishedAt: new Date().toISOString() })
    const restore = await patchSettings({ commentsCloseAfterDays: 0, commentsEnabled: true })
    try {
      const mk = async (data: Record<string, unknown>) => {
        const doc = await payload.create({ collection: 'comments', data: { authorEmail: 'secret@example.test', authorName: 'A', body: 'b', post: post.id, status: 'approved', ...data } as never, overrideAccess: true })
        seed.track('comments', doc.id)
        return doc
      }
      const root = await mk({ authorName: 'Root', authorUrl: 'https://example.test' })
      await mk({ authorName: 'Reply', parent: root.id })
      await mk({ authorName: 'Pending', status: 'pending' })

      const data = await loadComments({ payload, post, settings })
      expect(data?.count).toBe(2)
      expect(data?.open).toBe(true)
      expect(data?.closedMessage).toBeNull()
      expect(data?.threads).toHaveLength(1)
      expect(data?.threads[0].authorUrl).toBe('https://example.test')
      expect(data?.threads[0].children[0]).toMatchObject({ authorName: 'Reply', parent: root.id })
      expect(JSON.stringify(data)).not.toContain('secret@example.test')
      expect(data?.token).toMatch(/^\d+\./)

      // closed after N days
      const old = { ...post, publishedAt: '2000-01-01T00:00:00.000Z' }
      const restoreDays = await patchSettings({ commentsCloseAfterDays: 5 })
      try {
        const closed = await loadComments({ payload, post: old as never, settings: { ...settings, commentsCloseAfterDays: 5 } })
        expect(closed).toMatchObject({ closedMessage: 'Comments are closed on this post.', open: false })
      } finally {
        await restoreDays()
      }

      expect(await loadComments({ payload, post: { ...post, allowComments: false }, settings })).toBeNull()
      expect(await loadComments({ payload, post, settings: { ...settings, commentsEnabled: false } })).toBeNull()
    } finally {
      await restore()
    }
  })
})

describe('dateRouteTarget', () => {
  it('is a page for non-date segments, an archive for a free year/month, and a page when a page lives there', async () => {
    expect(await dateRouteTarget('about', 'us')).toBe('page')
    // 1999/12 has no page: archive
    expect(await dateRouteTarget('1999', '12')).toBe('archive')
    // a published nested page 1998 > 11 wins over the archive
    const parent = await seed.page({ slug: '1998' }).catch(() => null)
    if (parent) {
      await seed.page({ parent: parent.id, slug: '11' })
      expect(await dateRouteTarget('1998', '11')).toBe('page')
      expect(await dateRouteTarget('1998', '11', [])).toBe('page')
    }
  })
})

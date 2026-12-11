import { describe, expect, it } from 'vitest'

import {
  absoluteUrl,
  buildRss,
  buildSitemapEntries,
  escapeXml,
  feedItemFrom,
  PASSWORD_FEED_DESCRIPTION,
  robotsRules,
  type SeoPost,
} from '@/utilities/seo'
import { buildRedirectMap, normalizePath, planSlugChange, type StoredRedirect } from '@/utilities/redirects'

const base = 'https://example.test'
const post = (over: Partial<SeoPost>): SeoPost => ({
  _status: 'published',
  id: 1,
  slug: 'hello',
  title: 'Hello',
  visibility: 'public',
  ...over,
})

describe('escapeXml', () => {
  it('escapes markup characters and strips control characters', () => {
    expect(escapeXml(`<a href="x">Tom & 'Jerry'</a>\u0001`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;Tom &amp; &apos;Jerry&apos;&lt;/a&gt;',
    )
  })
})

describe('absoluteUrl', () => {
  it('joins origin and path', () => {
    expect(absoluteUrl('https://x.test/', '/posts/a')).toBe('https://x.test/posts/a')
    expect(absoluteUrl('https://x.test', '/')).toBe('https://x.test/')
    expect(absoluteUrl('https://x.test', 'https://other.test/a')).toBe('https://other.test/a')
  })
})

describe('feed items', () => {
  it('maps a public post with an absolute link', () => {
    const item = feedItemFrom(
      post({ excerpt: 'Short & sweet', publishedAt: '2026-11-01T10:00:00.000Z', slug: 'a b' }),
      base,
      () => ['Field notes'],
    )
    expect(item?.link).toBe('https://example.test/posts/a%20b')
    expect(item?.description).toBe('Short & sweet')
    expect(item?.pubDate).toBe('Sun, 01 Nov 2026 10:00:00 GMT')
    expect(item?.categories).toEqual(['Field notes'])
  })

  it('withholds everything but the title for password posts', () => {
    const item = feedItemFrom(post({ excerpt: 'secret', visibility: 'password' }), base, () => ['Secret cat'])
    expect(item?.description).toBe(PASSWORD_FEED_DESCRIPTION)
    expect(item?.categories).toEqual([])
  })

  it('drops private posts and drafts', () => {
    expect(feedItemFrom(post({ visibility: 'private' }), base)).toBeNull()
    expect(feedItemFrom(post({ _status: 'draft' }), base)).toBeNull()
  })

  it('builds escaped RSS with an atom self link', () => {
    const item = feedItemFrom(post({ title: 'Fish & <Chips>' }), base)!
    const xml = buildRss({
      description: 'Tag & line',
      items: [item],
      link: base + '/',
      selfUrl: base + '/feed.xml',
      title: 'Site "One"',
    })
    expect(xml).toContain('<atom:link href="https://example.test/feed.xml" rel="self" type="application/rss+xml" />')
    expect(xml).toContain('<title>Site &quot;One&quot;</title>')
    expect(xml).toContain('<title>Fish &amp; &lt;Chips&gt;</title>')
    expect(xml.startsWith('<?xml')).toBe(true)
  })
})

describe('sitemap', () => {
  const entries = buildSitemapEntries({
    authors: [
      { id: '1', slug: 'ann' },
      { id: '2', slug: 'nobody' },
    ],
    base,
    categories: [
      { id: '1', parent: null, slug: 'parent' },
      { id: '2', parent: '1', slug: 'child' },
      { id: '3', parent: null, slug: 'empty' },
    ],
    pages: [
      { _status: 'published', breadcrumbs: [{ url: '/about' }, { url: '/about/team' }], slug: 'team' },
      { _status: 'draft', slug: 'secret-page' },
    ],
    posts: [
      post({ author: '1', categories: ['2'], id: '1', slug: 'public', tags: ['7'] }),
      post({ id: '2', slug: 'locked', visibility: 'password' }),
      post({ id: '3', slug: 'hidden', visibility: 'private' }),
      post({ _status: 'draft', id: '4', slug: 'draft' }),
    ],
    tags: [
      { id: '7', slug: 'used' },
      { id: '8', slug: 'unused' },
    ],
  })
  const urls = entries.map((entry) => entry.url)

  it('lists public posts, nested pages and archives that have posts', () => {
    expect(urls).toContain('https://example.test/')
    expect(urls).toContain('https://example.test/posts/public')
    expect(urls).toContain('https://example.test/about/team')
    expect(urls).toContain('https://example.test/category/child')
    expect(urls).toContain('https://example.test/category/parent')
    expect(urls).toContain('https://example.test/tag/used')
    expect(urls).toContain('https://example.test/author/ann')
  })

  it('leaves out password, private, draft and empty archives', () => {
    for (const bad of ['locked', 'hidden', 'draft']) expect(urls).not.toContain(`https://example.test/posts/${bad}`)
    expect(urls).not.toContain('https://example.test/secret-page')
    expect(urls).not.toContain('https://example.test/category/empty')
    expect(urls).not.toContain('https://example.test/tag/unused')
    expect(urls).not.toContain('https://example.test/author/nobody')
  })
})

describe('robots', () => {
  it('disallows admin paths and links the sitemap', () => {
    const robots = robotsRules(false, base)
    expect(robots.rules).toMatchObject({ disallow: ['/admin', '/api', '/next/', '/search'] })
    expect(robots.sitemap).toBe('https://example.test/sitemap.xml')
  })
  it('disallows everything when discouraging search engines', () => {
    expect(robotsRules(true, base).rules).toMatchObject({ disallow: '/' })
  })
})

describe('redirect logic', () => {
  const custom = (id: number, from: string, url: string): StoredRedirect => ({ from, id, to: { type: 'custom', url } })

  it('normalises paths', () => {
    expect(normalizePath('/a/b/?x=1')).toBe('/a/b')
    expect(normalizePath('//a//b')).toBe('/a/b')
    expect(normalizePath('/')).toBe('/')
  })

  it('collapses chains and drops loops and self redirects', () => {
    const map = buildRedirectMap(
      [custom(1, '/a', '/b'), custom(2, '/b', '/c'), custom(3, '/x', '/y'), custom(4, '/y', '/x'), custom(5, '/s', '/s')],
      () => null,
    )
    expect(map['/a']?.to).toBe('/c')
    expect(map['/b']?.to).toBe('/c')
    expect(map['/x']).toBeUndefined()
    expect(map['/s']).toBeUndefined()
  })

  it('resolves references and skips unresolvable ones', () => {
    const ref = (id: number, from: string): StoredRedirect => ({
      from,
      id,
      to: { reference: { relationTo: 'posts', value: id }, type: 'reference' },
      type: '302',
    })
    const map = buildRedirectMap([ref(1, '/old'), ref(2, '/gone')], (r) => (r.value === 1 ? '/posts/new' : null))
    expect(map['/old']).toEqual({ status: 302, to: '/posts/new' })
    expect(map['/gone']).toBeUndefined()
  })

  it('plans a slug change without loops or chains', () => {
    const plan = planSlugChange('/posts/a', '/posts/b', [
      custom(1, '/posts/b', '/elsewhere'),
      custom(2, '/legacy', '/posts/a'),
    ])
    expect(plan.deleteIds).toEqual([1])
    expect(plan.retargetIds).toEqual([2])
    expect(plan.create).toBe(true)
  })

  it('reuses an existing redirect for the old path and ignores unchanged paths', () => {
    expect(planSlugChange('/posts/a', '/posts/b', [custom(9, '/posts/a', '/x')])).toMatchObject({
      create: false,
      reuseId: 9,
    })
    expect(planSlugChange('/posts/a', '/posts/a/', [])).toMatchObject({ create: false, deleteIds: [] })
  })
})

import '../helpers/nextMocks'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import AuthorPage, { generateMetadata as authorMeta } from '@/app/(frontend)/author/[slug]/page'
import AuthorPageN, { generateMetadata as authorNMeta } from '@/app/(frontend)/author/[slug]/page/[n]/page'
import CatchAllPage, { generateMetadata as catchAllMeta } from '@/app/(frontend)/[...slug]/page'
import CategoryPage, { generateMetadata as categoryMeta } from '@/app/(frontend)/category/[slug]/page'
import CategoryPageN, { generateMetadata as categoryNMeta } from '@/app/(frontend)/category/[slug]/page/[n]/page'
import MonthPage, { generateMetadata as monthMeta } from '@/app/(frontend)/[year]/[month]/page'
import MonthPageN, { generateMetadata as monthNMeta } from '@/app/(frontend)/[year]/[month]/page/[n]/page'
import HomePage from '@/app/(frontend)/page'
import PostsIndexPage, { generateMetadata as indexMeta } from '@/app/(frontend)/page/[n]/page'
import NotFound from '@/app/(frontend)/not-found'
import SearchPage, { generateMetadata as searchMeta } from '@/app/(frontend)/search/page'
import TagPage, { generateMetadata as tagMeta } from '@/app/(frontend)/tag/[slug]/page'
import TagPageN, { generateMetadata as tagNMeta } from '@/app/(frontend)/tag/[slug]/page/[n]/page'

import { authHeaders } from '../helpers/app'
import { expectNotFound, expectRedirect, resetNextMocks, setDraftMode, setHeaders } from '../helpers/nextMocks'
import { getTestPayload, setupSeed } from '../helpers/payload'
import { pageProps, renderPage, renderServer, textOf } from '../helpers/render'

const seed = setupSeed()
beforeEach(resetNextMocks)

const SETTING_KEYS = ['homepageDisplays', 'homepage', 'postsPage', 'postsPerPage'] as const

/** Patches Reading settings for one test and restores the previous values afterwards. */
let restore: (() => Promise<void>) | null = null
async function setReading(patch: Record<string, unknown>) {
  const payload = await getTestPayload()
  const before = (await payload.findGlobal({ depth: 0, slug: 'site-settings' })) as unknown as Record<string, unknown>
  const saved = Object.fromEntries(SETTING_KEYS.map((key) => [key, before[key] ?? null]))
  restore ??= async () => {
    await payload.updateGlobal({ data: saved as never, slug: 'site-settings' })
  }
  await payload.updateGlobal({ data: patch as never, slug: 'site-settings' })
}
afterEach(async () => {
  await restore?.()
  restore = null
})

const meta = async (fn: (a: never) => Promise<{ title?: unknown; description?: unknown; robots?: unknown }>, args: object) =>
  fn(pageProps(args) as never)

describe('home page', () => {
  // The seed makes a fresh database use the static Home page; these tests cover the blog index.
  beforeEach(() => setReading({ homepage: null, homepageDisplays: 'latestPosts', postsPage: null }))
  it('lists published posts only and hides private and draft posts from visitors', async () => {
    const live = await seed.post({ title: 'Home Live Post' })
    const priv = await seed.post({ title: 'Home Private Post', visibility: 'private' })
    const draft = await seed.post({ status: 'draft', title: 'Home Draft Post' })
    const html = await renderPage(HomePage, { searchParams: {} })
    expect(html).toContain(`/posts/${live.slug}`)
    expect(html).not.toContain(priv.slug)
    expect(html).not.toContain(draft.slug)
  })

  it('shows private posts to a signed-in viewer', async () => {
    const priv = await seed.post({ title: 'Home Private Visible', visibility: 'private' })
    const { headers } = await authHeaders(seed, 'editor')
    setHeaders(headers)
    expect(await renderPage(HomePage, { searchParams: {} })).toContain(priv.slug)
  })

  it('permanently redirects legacy filter urls to the archive routes', async () => {
    await expectRedirect(renderPage(HomePage, { searchParams: { category: 'news items' } }), '/category/news%20items', { permanent: true })
    await expectRedirect(renderPage(HomePage, { searchParams: { tag: 'travel' } }), '/tag/travel', { permanent: true })
  })

  it('renders the static homepage when configured and falls back to the post list when it is unpublished', async () => {
    const home = await seed.page({ layout: [{ blockType: 'pullQuote', quote: 'Static Home Title' }], title: 'Static Home' })
    await setReading({ homepage: home.id, homepageDisplays: 'staticPage' })
    const front = await renderPage(HomePage, { searchParams: {} })
    expect(textOf(front)).toContain('Static Home Title')
    // The front page's h1 is the (hidden) site title, not the page title.
    expect(front).toMatch(/<h1 class="index-title">[^<]+<\/h1>/)

    const draftHome = await seed.page({ layout: [{ blockType: 'pullQuote', quote: 'Unpublished Home' }], status: 'draft', title: 'Draft Home' })
    await setReading({ homepage: draftHome.id })
    const fallback = await renderPage(HomePage, { searchParams: {} })
    expect(textOf(fallback)).not.toContain('Unpublished Home')

    // In draft mode the unpublished homepage is shown (that is what the editor previews).
    setDraftMode(true)
    expect(textOf(await renderPage(HomePage, { searchParams: {} }))).toContain('Unpublished Home')
  })

  it('falls back to the post list when the static homepage is not selected', async () => {
    await setReading({ homepage: null, homepageDisplays: 'staticPage' })
    const post = await seed.post()
    expect(await renderPage(HomePage, { searchParams: {} })).toContain(post.slug)
  })

  it('shows pagination links when there is more than one page', async () => {
    await setReading({ postsPerPage: 1 })
    await seed.post()
    await seed.post()
    const html = await renderPage(HomePage, { searchParams: {} })
    expect(html).toContain('/page/2')
  })
})

describe('/page/[n]', () => {
  // The seed makes a fresh database use the static Home page; these tests cover the blog index.
  beforeEach(() => setReading({ homepage: null, homepageDisplays: 'latestPosts', postsPage: null }))
  it('404s for invalid page numbers and redirects page 1 to /', async () => {
    await expectNotFound(renderPage(PostsIndexPage, { params: { n: '0' } }))
    await expectNotFound(renderPage(PostsIndexPage, { params: { n: 'abc' } }))
    await expectRedirect(renderPage(PostsIndexPage, { params: { n: '1' } }), '/', { permanent: true })
  })

  it('renders page 2 and 404s past the last page', async () => {
    await setReading({ postsPerPage: 1 })
    await seed.post()
    await seed.post()
    const html = await renderPage(PostsIndexPage, { params: { n: '2' } })
    expect(html).toContain('/page/')
    await expectNotFound(renderPage(PostsIndexPage, { params: { n: '99999' } }))
  })

  it('404s when a static homepage is configured (the blog lives at the posts page)', async () => {
    const home = await seed.page()
    await setReading({ homepage: home.id, homepageDisplays: 'staticPage' })
    await expectNotFound(renderPage(PostsIndexPage, { params: { n: '2' } }))
  })

  it('titles the page after its number and keeps it out of the index', async () => {
    const result = await meta(indexMeta as never, { params: { n: '3' } })
    expect(String(result.title)).toMatch(/^Page 3 — /)
    expect(result.robots).toEqual({ follow: true, index: false })
  })
})

describe('archives', () => {
  it('category page lists its posts, including those of child categories', async () => {
    const parent = await seed.category()
    const child = await seed.category({ parent: parent.id })
    const inChild = await seed.post({ categories: [child.id] })
    const other = await seed.post()
    const html = await renderPage(CategoryPage, { params: { slug: parent.slug as string } })
    expect(html).toContain(`/posts/${inChild.slug}`)
    expect(html).not.toContain(other.slug)
    expect(textOf(html)).toContain(parent.name)
  })

  it('category/tag/author 404 for unknown terms', async () => {
    await expectNotFound(renderPage(CategoryPage, { params: { slug: 'no-such-category' } }))
    await expectNotFound(renderPage(TagPage, { params: { slug: 'no-such-tag' } }))
    await expectNotFound(renderPage(AuthorPage, { params: { slug: 'no-such-author' } }))
  })

  it('tag page lists tagged posts and the metadata names the tag', async () => {
    const tag = await seed.tag()
    const tagged = await seed.post({ tags: [tag.id] })
    const html = await renderPage(TagPage, { params: { slug: tag.slug as string } })
    expect(html).toContain(`/posts/${tagged.slug}`)
    const result = await meta(tagMeta as never, { params: { slug: tag.slug } })
    expect(String(result.title)).toContain(`Tag: ${tag.name}`)
  })

  it('metadata falls back to the site title for a missing term and marks later pages noindex', async () => {
    const missing = await meta(categoryMeta as never, { params: { slug: 'no-such-category' } })
    expect(String(missing.title)).not.toContain('Category:')
    const tag = await seed.tag()
    await seed.post({ tags: [tag.id] })
    const pageOne = await meta(tagNMeta as never, { params: { n: '1', slug: tag.slug } })
    expect(pageOne.robots).toBeUndefined()
    const bad = await meta(tagNMeta as never, { params: { n: 'x', slug: tag.slug } })
    expect(String(bad.title)).toContain('Tag:')
  })

  it('paged archives redirect /page/1, 404 bad numbers and pages past the end', async () => {
    const tag = await seed.tag()
    await seed.post({ tags: [tag.id] })
    const params = (n: string) => ({ n, slug: tag.slug as string })
    await expectRedirect(renderPage(TagPageN, { params: params('1') }), `/tag/${tag.slug}`, { permanent: true })
    await expectNotFound(renderPage(TagPageN, { params: params('0') }))
    await expectNotFound(renderPage(TagPageN, { params: params('5') }))
    const cat = await seed.category()
    await expectRedirect(renderPage(CategoryPageN, { params: { n: '1', slug: cat.slug as string } }), `/category/${cat.slug}`, { permanent: true })
    await expectNotFound(renderPage(CategoryPageN, { params: { n: 'x', slug: cat.slug as string } }))
  })

  it('serves page 2 of an archive with noindex metadata', async () => {
    await setReading({ postsPerPage: 1 })
    const tag = await seed.tag()
    await seed.post({ tags: [tag.id] })
    await seed.post({ tags: [tag.id] })
    const html = await renderPage(TagPageN, { params: { n: '2', slug: tag.slug as string } })
    expect(html).toContain('/posts/')
    const result = await meta(tagNMeta as never, { params: { n: '2', slug: tag.slug } })
    expect(String(result.title)).toContain('(page 2)')
    expect(result.robots).toEqual({ follow: true, index: false })
  })

  it('category and author paged metadata name the page and tolerate a bad number', async () => {
    const cat = await seed.category()
    await seed.post({ categories: [cat.id] })
    const second = await meta(categoryNMeta as never, { params: { n: '2', slug: cat.slug } })
    expect(String(second.title)).toContain('(page 2)')
    const bad = await meta(categoryNMeta as never, { params: { n: 'x', slug: cat.slug } })
    expect(String(bad.title)).toContain(`Category: ${cat.name}`)
    const author = await seed.author()
    await seed.post({ author: author.id })
    const slug = (author as unknown as { slug: string }).slug
    const authorSecond = await meta(authorNMeta as never, { params: { n: '2', slug } })
    expect(String(authorSecond.title)).toContain('(page 2)')
    const authorBad = await meta(authorNMeta as never, { params: { n: '0', slug } })
    expect(String(authorBad.title)).toContain('Author: ')
  })

  it('category metadata includes the description', async () => {
    const cat = await seed.category({ description: '  About this category  ' })
    await seed.post({ categories: [cat.id] })
    const result = await meta(categoryMeta as never, { params: { slug: cat.slug } })
    expect(result.description).toBe('About this category')
  })

  it('author archive lists the author posts and 404s for an author without posts', async () => {
    const author = await seed.author({ displayName: 'Archive Author' })
    const lonely = await seed.author({ displayName: 'Lonely Author' })
    const post = await seed.post({ author: author.id })
    const slug = (author as unknown as { slug: string }).slug
    const html = await renderPage(AuthorPage, { params: { slug } })
    expect(html).toContain(`/posts/${post.slug}`)
    expect(textOf(html)).toContain('Archive Author')
    await expectNotFound(renderPage(AuthorPage, { params: { slug: (lonely as unknown as { slug: string }).slug } }))
    const result = await meta(authorMeta as never, { params: { slug } })
    expect(String(result.title)).toContain('Author: ')
    await expectRedirect(renderPage(AuthorPageN, { params: { n: '1', slug } }), `/author/${slug}`, { permanent: true })
    await expectNotFound(renderPage(AuthorPageN, { params: { n: 'z', slug } }))
  })
})

describe('date archives and nested pages', () => {
  const published = async () => {
    const post = await seed.post({ publishedAt: '2031-03-15T10:00:00.000Z' })
    return post
  }

  it('lists posts of a month and 404s for empty or invalid months', async () => {
    const post = await published()
    const html = await renderPage(MonthPage, { params: { month: '03', year: '2031' }, searchParams: {} })
    expect(html).toContain(`/posts/${post.slug}`)
    await expectNotFound(renderPage(MonthPage, { params: { month: '04', year: '2031' }, searchParams: {} }))
    await expectNotFound(renderPage(MonthPage, { params: { month: '13', year: '2031' }, searchParams: {} }))
    const result = await meta(monthMeta as never, { params: { month: '03', year: '2031' }, searchParams: {} })
    expect(String(result.title)).toMatch(/^Month: /)
  })

  it('lets a real page at /<year>/<month> win over the archive', async () => {
    const year = await seed.page({ slug: '2032' })
    const month = await seed.page({ parent: year.id, slug: '07', title: 'Nested Month Page' })
    expect(month.slug).toBe('07')
    const html = await renderPage(MonthPage, { params: { month: '07', year: '2032' }, searchParams: {} })
    expect(textOf(html)).toContain('Nested Month Page')
    const result = await meta(monthMeta as never, { params: { month: '07', year: '2032' }, searchParams: {} })
    expect(result.title).toBe('Nested Month Page')
  })

  it('serves date archive pages with page numbers', async () => {
    await published()
    await expectRedirect(
      renderPage(MonthPageN, { params: { month: '03', n: '1', year: '2031' }, searchParams: {} }),
      '/2031/03',
      { permanent: true },
    )
    await expectNotFound(renderPage(MonthPageN, { params: { month: '03', n: 'x', year: '2031' }, searchParams: {} }))
    await expectNotFound(renderPage(MonthPageN, { params: { month: '03', n: '9', year: '2031' }, searchParams: {} }))
    const result = await meta(monthNMeta as never, { params: { month: '03', n: '1', year: '2031' }, searchParams: {} })
    expect(String(result.title)).toMatch(/^Month: /)
  })

  it('hands /<year>/<month>/page/<n> to a real nested page when one exists', async () => {
    const year = await seed.page({ slug: '2033' })
    const month = await seed.page({ parent: year.id, slug: '08' })
    const pageSeg = await seed.page({ parent: month.id, slug: 'page' })
    await seed.page({ parent: pageSeg.id, slug: '4', title: 'Deep Nested Four' })
    const html = await renderPage(MonthPageN, { params: { month: '08', n: '4', year: '2033' }, searchParams: {} })
    expect(textOf(html)).toContain('Deep Nested Four')
    const result = await meta(monthNMeta as never, { params: { month: '08', n: '4', year: '2033' }, searchParams: {} })
    expect(result.title).toBe('Deep Nested Four')
  })
})

describe('catch-all pages', () => {
  it('renders a published page by path and 404s otherwise', async () => {
    const parent = await seed.page()
    const child = await seed.page({ parent: parent.id, title: 'Child Page Title' })
    const html = await renderPage(CatchAllPage, { params: { slug: [parent.slug as string, child.slug as string] }, searchParams: {} })
    expect(textOf(html)).toContain('Child Page Title')
    await expectNotFound(renderPage(CatchAllPage, { params: { slug: ['nope-nothing-here'] }, searchParams: {} }))
    const result = await meta(catchAllMeta as never, {
      params: { slug: [parent.slug, child.slug] },
      searchParams: {},
    })
    expect(result.title).toBe('Child Page Title')
  })

  it('hides unpublished pages from visitors but shows them in draft mode', async () => {
    const draft = await seed.page({ status: 'draft', title: 'Secret Draft Page' })
    await expectNotFound(renderPage(CatchAllPage, { params: { slug: [draft.slug as string] }, searchParams: {} }))
    setDraftMode(true)
    const html = await renderPage(CatchAllPage, { params: { slug: [draft.slug as string] }, searchParams: {} })
    expect(textOf(html)).toContain('Secret Draft Page')
  })
})

describe('search', () => {
  it('shows an empty state without a query', async () => {
    const html = await renderPage(SearchPage, { searchParams: {} })
    expect(html).toMatch(/search/i)
  })

  it('finds a published post by its title and not a draft', async () => {
    const needle = `zebratron${Math.random().toString(36).slice(2, 8)}`
    const live = await seed.post({ title: `Searchable ${needle}` })
    const draft = await seed.post({ status: 'draft', title: `Hidden ${needle}` })
    const html = await renderPage(SearchPage, { searchParams: { q: needle } })
    expect(html).toContain(`/posts/${live.slug}`)
    expect(html).not.toContain(draft.slug)
  })

  it('uses the first value of repeated params and trims the query', async () => {
    const needle = `quokka${Math.random().toString(36).slice(2, 8)}`
    const live = await seed.post({ title: `Found ${needle}` })
    const html = await renderPage(SearchPage, { searchParams: { q: [`  ${needle}  `, 'other'] } })
    expect(html).toContain(live.slug)
  })

  it('paginates results with ?page= links that keep the query', async () => {
    await setReading({ postsPerPage: 1 })
    const needle = `okapi${Math.random().toString(36).slice(2, 8)}`
    await seed.post({ title: `First ${needle}` })
    await seed.post({ title: `Second ${needle}` })
    const first = await renderPage(SearchPage, { searchParams: { q: needle } })
    expect(first).toContain(`page=2`)
    const second = await renderPage(SearchPage, { searchParams: { page: '2', q: needle } })
    expect(second).toContain(`q=${needle}`)
    expect(second).toContain('/posts/')
  })

  it('404s on an invalid page and redirects an explicit page=1', async () => {
    await expectNotFound(renderPage(SearchPage, { searchParams: { page: '0', q: 'x' } }))
    await expectRedirect(renderPage(SearchPage, { searchParams: { page: '1', q: 'hello world' } }), '/search?q=hello+world', {
      permanent: true,
    })
  })

  it('404s when the page is beyond the results', async () => {
    await expectNotFound(renderPage(SearchPage, { searchParams: { page: '4', q: 'qqqnomatchqqq' } }))
  })

  it('metadata is noindex and carries the query', async () => {
    const withQuery = await meta(searchMeta as never, { searchParams: { q: 'rain' } })
    expect(String(withQuery.title)).toMatch(/^Search: rain — /)
    expect(withQuery.robots).toEqual({ follow: true, index: false })
    const without = await meta(searchMeta as never, { searchParams: {} })
    expect(String(without.title)).toMatch(/^Search — /)
  })
})

describe('not-found', () => {
  it('renders the active theme not-found template', async () => {
    const html = await renderServer(NotFound)
    expect(textOf(html)).toMatch(/404|not found/i)
  })
})

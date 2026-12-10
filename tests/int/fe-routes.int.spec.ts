import '../helpers/nextMocks'
import '../helpers/frontend'

import { beforeEach, describe, expect, it } from 'vitest'

import { archiveBasePath, ArchiveRoute, archiveMetadata } from '@/frontend/ArchiveRoute'
import { CatchAll, catchAllMetadata } from '@/frontend/CatchAll'
import { siteConfig } from '@/site.config'

import { patchSettings } from '../helpers/frontend'
import { expectNotFound, expectRedirect, nextSpies, resetNextMocks, setDraftMode } from '../helpers/nextMocks'
import { setupSeed } from '../helpers/payload'
import { pageProps, parseHtml, renderServer, textOf } from '../helpers/render'

const seed = setupSeed()

beforeEach(resetNextMocks)

const catchAll = (slug: string[], searchParams: Record<string, string> = {}) =>
  CatchAll(pageProps({ params: { slug }, searchParams }) as never)
const html = (slug: string[], searchParams: Record<string, string> = {}) =>
  renderServer(CatchAll, pageProps({ params: { slug }, searchParams }) as never)

describe('CatchAll', () => {
  it('renders a published page through the active theme', async () => {
    const page = await seed.page({ title: 'About the Fox' })
    const out = await html([page.slug as string])
    expect(textOf(out)).toContain('About the Fox')
    expect(parseHtml(out).querySelector('h1')).toBeTruthy()
  })

  it('renders a nested page at its full path and 404s at a wrong one', async () => {
    const parent = await seed.page()
    const child = await seed.page({ parent: parent.id, title: 'Nested Child Title' })
    expect(textOf(await html([parent.slug as string, child.slug as string]))).toContain('Nested Child Title')
    await expectNotFound(catchAll(['wrong', child.slug as string]))
  })

  it('404s for an unknown path and for a draft page when not in draft mode', async () => {
    await expectNotFound(catchAll(['no-such-page-xyz']))
    const draft = await seed.page({ status: 'draft' })
    await expectNotFound(catchAll([draft.slug as string]))
  })

  it('shows a draft page in draft mode, and an empty editor shell for an unsaved page', async () => {
    const draft = await seed.page({ status: 'draft', title: 'Secret Draft Heading' })
    setDraftMode(true)
    expect(textOf(await html([draft.slug as string]))).toContain('Secret Draft Heading')
    // unsaved page found by ?id=
    expect(textOf(await html(['unsaved-slug'], { id: String(draft.id) }))).toContain('Secret Draft Heading')
    // nothing at all: no 404 in draft mode, the template renders empty
    const empty = await html(['definitely-missing'])
    expect(typeof empty).toBe('string')
  })

  describe('as the posts page of a static front page', () => {
    it('lists posts, paginates, canonicalises /page/1 and 404s past the last page', async () => {
      const posts = await seed.page({ title: 'The Journal' })
      const restore = await patchSettings({ homepageDisplays: 'staticPage', postsPage: posts.id, postsPerPage: 1 })
      try {
        await seed.post()
        await seed.post()
        const first = await html([posts.slug as string])
        expect(textOf(first)).toContain('The Journal')
        expect(parseHtml(first).querySelector('a[href$="/page/2"]')).toBeTruthy()

        const second = await html([posts.slug as string, 'page', '2'])
        expect(textOf(second)).toContain('The Journal')
        expect(parseHtml(second).querySelector('a[href="/' + posts.slug + '"], a[href="/' + posts.slug + '/"]')).toBeTruthy()

        await expectRedirect(catchAll([posts.slug as string, 'page', '1']), `/${posts.slug}`, { permanent: true })
        await expectNotFound(catchAll([posts.slug as string, 'page', '9999']))
        await expectRedirect(catchAll([posts.slug as string], { category: 'news' }), '/category/news', { permanent: true })
        await expectRedirect(catchAll([posts.slug as string], { tag: 'a b' }), '/tag/a%20b', { permanent: true })
      } finally {
        await restore()
      }
    })

    it('does not treat /page/N under an ordinary page as pagination', async () => {
      const page = await seed.page()
      await expectNotFound(catchAll([page.slug as string, 'page', '2']))
      // nor under a missing parent
      await expectNotFound(catchAll(['nope-parent', 'page', '2']))
    })

    it('a page that is not the posts page ignores filters and renders as a page', async () => {
      const posts = await seed.page()
      const other = await seed.page({ title: 'Other Page Title' })
      const restore = await patchSettings({ homepageDisplays: 'staticPage', postsPage: posts.id })
      try {
        expect(textOf(await html([other.slug as string], { category: 'x' }))).toContain('Other Page Title')
        expect(nextSpies.permanentRedirect).not.toHaveBeenCalled()
      } finally {
        await restore()
      }
    })
  })
})

describe('catchAllMetadata', () => {
  it('uses SEO fields, falling back to the title, and the site name for unknown pages', async () => {
    const media = await seed.media({ alt: 'Share image' })
    const seo = await seed.page({ meta: { description: 'Meta desc', image: media.id, title: 'SEO Title' }, title: 'Plain' })
    const meta = await catchAllMetadata(pageProps({ params: { slug: [seo.slug as string] } }) as never)
    expect(meta).toMatchObject({ description: 'Meta desc', title: 'SEO Title' })
    expect(meta.openGraph?.images).toEqual([{ alt: 'Share image', url: media.url }])

    const plain = await seed.page({ title: 'Plain Title' })
    const m2 = await catchAllMetadata(pageProps({ params: { slug: [plain.slug as string] } }) as never)
    expect(m2).toMatchObject({ description: undefined, title: 'Plain Title' })
    expect(m2.openGraph?.images).toBeUndefined()

    expect(await catchAllMetadata(pageProps({ params: { slug: ['unknown-zzz'] } }) as never)).toEqual({ title: siteConfig.name })
  })

  it('reads drafts in draft mode', async () => {
    const draft = await seed.page({ status: 'draft', title: 'Draft Meta Title' })
    setDraftMode(true)
    const meta = await catchAllMetadata(pageProps({ params: { slug: ['x'] }, searchParams: { id: String(draft.id) } }) as never)
    expect(meta.title).toBe('Draft Meta Title')
  })
})

describe('archiveBasePath', () => {
  it('builds canonical paths and decodes safely', () => {
    expect(archiveBasePath({ kind: 'date', month: '03', year: '2026' })).toBe('/2026/03')
    expect(archiveBasePath({ kind: 'category', slug: 'a b' })).toBe('/category/a%20b')
    expect(archiveBasePath({ kind: 'tag', slug: 'a%20b' })).toBe('/tag/a%20b')
    // a malformed escape is kept as is
    expect(archiveBasePath({ kind: 'author', slug: '100%' })).toBe('/author/100%25')
  })
})

describe('ArchiveRoute', () => {
  const render = (request: Parameters<typeof ArchiveRoute>[0]['request'], page = 1, explicitPageOne = false) =>
    renderServer(ArchiveRoute, { explicitPageOne, page, request })

  it('lists a category (with its sub-categories) with its description and title', async () => {
    const parent = await seed.category({ description: ' Parent description ' })
    const child = await seed.category({ parent: parent.id })
    await seed.post({ categories: [parent.id], title: 'Parent Post Title' })
    await seed.post({ categories: [child.id], title: 'Child Post Title' })
    const out = await render({ kind: 'category', slug: parent.slug as string })
    const text = textOf(out)
    expect(text).toContain('Parent Post Title')
    expect(text).toContain('Child Post Title')
    expect(text).toContain(parent.name)
    expect(text).toContain('Parent description')

    const meta = await archiveMetadata({ kind: 'category', slug: parent.slug as string }, 1)
    expect(meta.title).toContain(`Category: ${parent.name}`)
    expect(meta.description).toBe('Parent description')
    expect(meta.robots).toBeUndefined()
  })

  it('lists a tag and hides drafts and private posts from visitors', async () => {
    const tag = await seed.tag()
    await seed.post({ tags: [tag.id], title: 'Public Tagged' })
    await seed.post({ tags: [tag.id], title: 'Private Tagged', visibility: 'private' })
    await seed.post({ status: 'draft', tags: [tag.id], title: 'Draft Tagged' })
    const text = textOf(await render({ kind: 'tag', slug: tag.slug as string }))
    expect(text).toContain('Public Tagged')
    expect(text).not.toContain('Private Tagged')
    expect(text).not.toContain('Draft Tagged')
  })

  it('lists an author (only with posts) and 404s for unknown or empty authors', async () => {
    const author = await seed.author({ displayName: 'Ann Author' })
    await seed.post({ author: author.id, title: 'By Ann' })
    const out = await render({ kind: 'author', slug: author.slug as string })
    expect(textOf(out)).toContain('Ann Author')
    expect(textOf(out)).toContain('By Ann')
    expect(textOf(out)).not.toContain(author.email)

    const empty = await seed.author()
    await expectNotFound(render({ kind: 'author', slug: empty.slug as string }))
    await expectNotFound(render({ kind: 'author', slug: 'nobody-zzz' }))
    expect((await archiveMetadata({ kind: 'author', slug: 'nobody-zzz' }, 1)).title).toBeTruthy()
  })

  it('lists a month, 404s for an empty or invalid month', async () => {
    await seed.post({ publishedAt: '2031-07-15T12:00:00.000Z', title: 'July Post 2031' })
    const text = textOf(await render({ kind: 'date', month: '07', year: '2031' }))
    expect(text).toContain('July 2031')
    expect(text).toContain('July Post 2031')
    expect((await archiveMetadata({ kind: 'date', month: '07', year: '2031' }, 1)).title).toContain('Month: July 2031')
    await expectNotFound(render({ kind: 'date', month: '08', year: '2031' }))
    await expectNotFound(render({ kind: 'date', month: '13', year: '2031' }))
    await expectNotFound(render({ kind: 'category', slug: 'missing-category-zzz' }))
    await expectNotFound(render({ kind: 'tag', slug: 'missing-tag-zzz' }))
    // an unknown kind (bad route wiring) is a 404 rather than a crash
    await expectNotFound(render({ kind: 'bogus', slug: 'x' } as never))
  })

  it('paginates: page 2 is noindex, page 1 via /page/1 redirects, out-of-range 404s', async () => {
    const restore = await patchSettings({ postsPerPage: 1 })
    try {
      const tag = await seed.tag()
      await seed.post({ tags: [tag.id] })
      await seed.post({ tags: [tag.id] })
      const request = { kind: 'tag', slug: tag.slug as string } as const
      const one = await render(request, 1)
      expect(parseHtml(one).querySelector(`a[href="/tag/${tag.slug}/page/2"]`)).toBeTruthy()
      expect(await render(request, 2)).toBeTruthy()
      const meta = await archiveMetadata(request, 2)
      expect(meta.robots).toEqual({ follow: true, index: false })
      expect(meta.title).toContain('(page 2)')
      await expectNotFound(render(request, 3))
      await expectRedirect(() => render(request, 1, true), `/tag/${tag.slug}`, { permanent: true })
    } finally {
      await restore()
    }
  })

  it('shows private posts to a logged-in viewer', async () => {
    const { signInAs } = await import('../helpers/frontend')
    const tag = await seed.tag()
    await seed.post({ tags: [tag.id], title: 'Members Only Post', visibility: 'private' })
    await seed.post({ tags: [tag.id], title: 'Open Post' })
    await signInAs(await seed.user('editor'))
    expect(textOf(await render({ kind: 'tag', slug: tag.slug as string }))).toContain('Members Only Post')
  })

  it('renders in draft mode too', async () => {
    const tag = await seed.tag()
    await seed.post({ tags: [tag.id] })
    setDraftMode(true)
    expect(await render({ kind: 'tag', slug: tag.slug as string })).toBeTruthy()
  })
})

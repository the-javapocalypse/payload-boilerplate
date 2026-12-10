import '../helpers/nextMocks'

import React from 'react'
import { describe, expect, it } from 'vitest'

import type { Media, Post } from '@/payload-types'
import { Archive as MagArchive } from '@/themes/magazine/templates/Archive'
import { Home as MagHome } from '@/themes/magazine/templates/Home'
import { WidePage as MagWidePage } from '@/themes/magazine/templates/Page'
import { Search as MagSearch } from '@/themes/magazine/templates/Search'
import { Single as MagSingle } from '@/themes/magazine/templates/Single'
import { Card as MagCard, Byline } from '@/themes/magazine/Card'
import { Layout as MagLayout } from '@/themes/magazine/Layout'
import { magazineBlocks } from '@/themes/magazine/blocks'
import { Archive as OooArchive } from '@/themes/ooo/templates/Archive'
import { Home as OooHome } from '@/themes/ooo/templates/Home'
import { WidePage as OooWidePage } from '@/themes/ooo/templates/Page'
import { Search as OooSearch } from '@/themes/ooo/templates/Search'
import { Single as OooSingle } from '@/themes/ooo/templates/Single'
import { Card as OooCard, Lead, StripCard } from '@/themes/ooo/Card'
import { Layout as OooLayout } from '@/themes/ooo/Layout'
import { themes } from '@/themes/registry.generated'
import { resolveTheme } from '@/themes/resolveTheme'

import type { SingleTemplateProps } from '@/themes/contract'

import { parseHtml, renderHtml, renderServer, textOf } from '../helpers/render'

const blocks = resolveTheme('ooo', themes).blocks
const magBlocks = resolveTheme('magazine', themes).blocks
const settings = { dateFormat: 'long', language: 'en', timezone: 'UTC' } as never

function media(over: Partial<Media> = {}): Media {
  return {
    alt: 'A photo',
    createdAt: '2025-01-01T00:00:00.000Z',
    filename: 'p.png',
    height: 100,
    id: 1,
    updatedAt: '2025-01-01T00:00:00.000Z',
    url: '/media/p.png',
    width: 200,
    sizes: {
      large: { height: 600, url: '/media/p-large.png', width: 900 },
      medium: { height: 300, url: '/media/p-medium.png', width: 450 },
    },
    ...over,
  } as Media
}

let nextId = 1
function post(over: Partial<Post> = {}): Post {
  const id = nextId++
  return {
    createdAt: '2025-01-01T00:00:00.000Z',
    id,
    publishedAt: '2025-03-04T12:00:00.000Z',
    slug: `post-${id}`,
    title: `Post ${id}`,
    updatedAt: '2025-01-01T00:00:00.000Z',
    ...over,
  } as Post
}

const menu = (labels: string[] = []) =>
  ({
    items: labels.map((label, i) => ({ appearance: 'link', href: `/${label}`, icon: null, id: String(i), kind: 'link', label, newTab: false })),
    topLevelIcons: 'hide',
  }) as never

const chrome = (over: Record<string, unknown> = {}) => ({
  adminPath: '/admin',
  children: <p id="child">Body</p>,
  footerMenu: menu(),
  footerText: '',
  headerMenu: menu(),
  language: 'en',
  logo: null,
  showAdminLink: false,
  showTaglineInHeader: false,
  siteTitle: 'My Site',
  tagline: '',
  ...over,
})

const pagination = {
  next: '/page/2',
  page: 1,
  pages: [
    { current: true, href: '/', kind: 'page', n: 1 },
    { current: false, href: '/page/2', kind: 'page', n: 2 },
  ],
  prev: null,
  totalPages: 2,
} as never

describe('ooo Card parts', () => {
  it('Lead links to the post with the large image and a Read affordance', () => {
    const p = post({ hero: media(), slug: 'lead-one', title: 'Lead One' })
    const doc = parseHtml(renderHtml(<Lead post={p} />))
    const a = doc.querySelector('a.ooo-hero')!
    expect(a.getAttribute('href')).toBe('/posts/lead-one')
    expect(a.getAttribute('aria-label')).toBe('Read Lead One')
    expect(a.querySelector('img')!.getAttribute('src')).toBe('/media/p-large.png')
    expect(a.querySelector('.ooo-hero-read')!.textContent).toBe('Read')
  })

  it('Lead shows a placeholder without hero and marks protected titles', () => {
    const html = renderHtml(<Lead post={post({ title: 'Secret', visibility: 'password' })} />)
    expect(html).toContain('ooo-hero-placeholder')
    expect(html).not.toContain('<img')
    expect(html).toContain('Read Protected: Secret')
  })

  it('StripCard uses the medium size, falls back to the original file, or a placeholder', () => {
    expect(renderHtml(<StripCard post={post({ hero: media() })} />)).toContain('/media/p-medium.png')
    const noSizes = renderHtml(<StripCard post={post({ hero: media({ sizes: {} }) })} />)
    expect(noSizes).toContain('src="/media/p.png"')
    expect(noSizes).toContain('width="200"')
    const none = renderHtml(<StripCard post={post({ hero: 5 })} />)
    expect(none).toContain('ooo-card-placeholder')
    expect(renderHtml(<StripCard post={post({ title: 'Locked', visibility: 'password' })} />)).toContain('aria-label="Protected: Locked"')
  })

  it('Card shows excerpt unless the post is password protected', () => {
    const open = parseHtml(renderHtml(<OooCard post={post({ excerpt: 'Short text', hero: media() })} />))
    expect(open.querySelector('.ooo-excerpt')!.textContent).toBe('Short text')
    expect(open.querySelector('img')!.getAttribute('alt')).toBe('A photo')
    const locked = parseHtml(renderHtml(<OooCard post={post({ excerpt: 'Hidden', title: 'T', visibility: 'password' })} />))
    expect(locked.querySelector('.ooo-excerpt')).toBeNull()
    expect(locked.querySelector('h2')!.textContent).toBe('Protected: T')
    expect(locked.querySelector('.ooo-card-placeholder')).not.toBeNull()
  })
})

describe('ooo Layout', () => {
  it('renders brand, skip link, main content and no optional chrome by default', () => {
    const doc = parseHtml(renderHtml(<OooLayout {...chrome()} />))
    expect(doc.querySelector('a.skip-link')!.getAttribute('href')).toBe('#content')
    expect(doc.querySelector('.site-title a')!.textContent).toBe('My Site')
    expect(doc.querySelector('main#content #child')).not.toBeNull()
    expect(doc.querySelector('.site-logo')).toBeNull()
    expect(doc.querySelector('.site-tagline')).toBeNull()
    expect(doc.querySelector('.site-header nav')).toBeNull()
    expect(doc.querySelector('.site-footer-meta a')).toBeNull()
  })

  it('renders logo, tagline, menus, search, footer text and admin link when enabled', () => {
    const doc = parseHtml(
      renderHtml(
        <OooLayout
          {...chrome({
            footerMenu: menu(['privacy']),
            footerText: 'Copyright',
            headerMenu: menu(['about']),
            logo: { alt: 'Logo', url: '/logo.png' },
            showAdminLink: true,
            showTaglineInHeader: true,
            tagline: 'A tagline',
          })}
          showSearch
        />,
      ),
    )
    expect(doc.querySelector('img.site-logo')!.getAttribute('src')).toBe('/logo.png')
    expect(doc.querySelector('.site-tagline')!.textContent).toBe('A tagline')
    expect(doc.querySelector('.site-header a[href="/about"]')).not.toBeNull()
    expect(doc.querySelector('.site-header form')).not.toBeNull()
    expect(doc.querySelector('.site-footer a[href="/privacy"]')).not.toBeNull()
    expect(doc.querySelector('.site-footer-meta p')!.textContent).toBe('Copyright')
    expect(doc.querySelector('.site-footer-meta a')!.getAttribute('href')).toBe('/admin')
  })

  it('shows the header menu wrapper for search alone and hides the tagline when empty', () => {
    const doc = parseHtml(renderHtml(<OooLayout {...chrome({ showTaglineInHeader: true })} showSearch />))
    expect(doc.querySelector('.site-header form')).not.toBeNull()
    expect(doc.querySelector('.site-tagline')).toBeNull()
  })
})

describe('ooo templates', () => {
  const base = { blocks, isDraft: false, settings }

  it('Home: lead, filmstrip of six, then the remaining cards', () => {
    const posts = Array.from({ length: 9 }, (_, i) => post({ title: `H${i}` }))
    const doc = parseHtml(renderHtml(<OooHome {...base} heading={{ href: '/', text: 'Journal' }} pagination={pagination} posts={posts} />))
    expect(doc.querySelector('h1 a')!.textContent).toBe('Journal')
    expect(doc.querySelectorAll('a.ooo-hero')).toHaveLength(1)
    expect(doc.querySelector('.ooo-strip')!.className).toContain('ooo-strip--overlap')
    expect(doc.querySelectorAll('.ooo-strip a.ooo-strip-item')).toHaveLength(6)
    expect(doc.querySelectorAll('section[aria-label="Further stories"] .ooo-card')).toHaveLength(2)
    expect(doc.querySelector('nav.pagination a[href="/page/2"]')).not.toBeNull()
  })

  it('Home: no lead means no overlap, and no posts means no sections', () => {
    const noLead = parseHtml(renderHtml(<OooHome {...base} heading={{ href: '/', text: 'J' }} pagination={null} posts={[]} />))
    expect(noLead.querySelector('.ooo-strip')).toBeNull()
    expect(noLead.querySelector('.ooo-hero')).toBeNull()
    expect(noLead.querySelector('.ooo-grid')).toBeNull()
    const one = parseHtml(renderHtml(<OooHome {...base} heading={{ href: '/', text: 'J' }} pagination={null} posts={[post(), post()]} />))
    expect(one.querySelector('.ooo-strip')!.className).toBe('ooo-strip ooo-strip--overlap')
    expect(one.querySelector('.ooo-grid')).toBeNull()
  })

  it('Archive: header with avatar and description, grid of cards, or the empty message', () => {
    const doc = parseHtml(
      renderHtml(
        <OooArchive
          {...base}
          author={{ avatar: { alt: '', height: 10, url: '/a.png', width: 10 }, name: 'Ann' } as never}
          description="About them"
          kind="author"
          label="Author"
          pagination={pagination}
          posts={[post(), post()]}
          title="Ann"
        />,
      ),
    )
    expect(doc.querySelector('.ooo-archive')!.className).toContain('archive-author')
    expect(doc.querySelector('.ooo-kicker')!.textContent).toBe('Author')
    expect(doc.querySelector('img.ooo-avatar')!.getAttribute('alt')).toBe('')
    expect(doc.querySelector('h1')!.textContent).toBe('Ann')
    expect(doc.querySelectorAll('.ooo-grid .ooo-card')).toHaveLength(2)

    const empty = parseHtml(renderHtml(<OooArchive {...base} kind="tag" label="Tag" pagination={null} posts={[]} title="Nothing" />))
    expect(empty.querySelector('.ooo-empty')!.textContent).toBe('No posts found here yet.')
    expect(empty.querySelector('img')).toBeNull()
  })

  it('Search: form only without a query', () => {
    const doc = parseHtml(renderHtml(<OooSearch {...base} pagination={null} query="" results={[]} totalResults={0} />))
    expect(doc.querySelector('h1')!.textContent).toBe('Search')
    expect(doc.querySelector('.ooo-grid')).toBeNull()
    expect(doc.querySelector('.ooo-empty')).toBeNull()
  })

  it('Search: results, singular count, page and protected labels, dates only for posts', () => {
    const results = [
      { date: '2025-03-04T12:00:00.000Z', excerpt: 'Ex', href: '/posts/a', id: 'p1', protected: false, title: 'Alpha', type: 'post' },
      { date: null, excerpt: '', href: '/about', id: 'g1', protected: false, title: 'About', type: 'page' },
      { date: '2025-03-04T12:00:00.000Z', excerpt: '', href: '/posts/s', id: 'p2', protected: true, title: 'Sec', type: 'post' },
    ] as never
    const doc = parseHtml(renderHtml(<OooSearch {...base} pagination={null} query="al" results={results} totalResults={3} />))
    expect(doc.querySelector('h1')!.textContent).toBe('Results for “al”')
    expect(doc.querySelector('.ooo-excerpt')!.textContent).toBe('3 results')
    const cards = [...doc.querySelectorAll('a.ooo-card--text')]
    expect(cards.map((c) => c.querySelector('.ooo-kicker')!.textContent)).toEqual(['Post', 'Page', 'Post'])
    expect(cards[0].querySelector('time')!.textContent).toBe('March 4, 2025')
    expect(cards[1].querySelector('time')).toBeNull()
    expect(cards[2].querySelector('h2')!.textContent).toBe('Protected: Sec')

    const one = parseHtml(renderHtml(<OooSearch {...base} pagination={null} query="al" results={[results[0]] as never} totalResults={1} />))
    expect(one.querySelector('.ooo-excerpt')!.textContent).toBe('1 result')
    const none = parseHtml(renderHtml(<OooSearch {...base} pagination={null} query="zz" results={[]} totalResults={0} />))
    expect(none.querySelector('.ooo-empty')!.textContent).toBe('No results.')
  })

  const pageLayout = [{ blockType: 'callout', id: 'c1', text: 'Callout text', title: 'Heads up' }] as never

  it('WidePage: falls back to the default page when no page is loaded', () => {
    const html = renderHtml(<OooWidePage {...base} hero={null} page={null} />)
    expect(html).not.toContain('ooo-article')
  })

  it('WidePage: title, hero, layout blocks, and draft placeholder', () => {
    const page = { id: 7, layout: pageLayout, title: 'About us' } as never
    const doc = parseHtml(renderHtml(<OooWidePage {...base} hero={{ alt: 'Hero', height: 1, url: '/h.png', width: 2 }} page={page} />))
    expect(doc.querySelector('article')!.getAttribute('data-template')).toBe('wide')
    expect(doc.querySelector('h1')!.textContent).toBe('About us')
    expect(doc.querySelector('figure img')!.getAttribute('src')).toBe('/h.png')
    expect(doc.querySelector('.ooo-article-body')!.textContent).toContain('Callout text')

    const empty = { id: 8, layout: [], title: 'Empty' } as never
    expect(parseHtml(renderHtml(<OooWidePage {...base} hero={null} page={empty} />)).querySelector('.ooo-article-body')!.textContent).toBe('')
    expect(parseHtml(renderHtml(<OooWidePage {...base} hero={null} isDraft page={empty} />)).querySelector('.ooo-article-body .dek')!.textContent).toBe('Body')
    expect(parseHtml(renderHtml(<OooWidePage {...base} hero={null} page={{ id: 9, title: 'No layout' } as never} />)).querySelector('figure')).toBeNull()
  })

  const single = (over: Record<string, unknown> = {}) =>
    ({
      ...base,
      author: 'Ann',
      categories: null,
      date: null,
      hero: null,
      post: post({ title: 'Story', layout: pageLayout }),
      readingTime: null,
      ...over,
    }) as unknown as SingleTemplateProps

  it('Single: delegates to base for missing and locked posts', () => {
    expect(renderHtml(<OooSingle {...single({ post: null })} />)).toContain('Draft preview')
    const locked = renderHtml(<OooSingle {...single({ locked: { action: async () => {}, failed: true } })} />)
    expect(locked).toContain('post-locked')
    expect(locked).toContain('That password is not correct.')
  })

  it('Single: head, meta line, hero, body, navigation and comments slot', () => {
    const doc = parseHtml(
      renderHtml(
        <OooSingle
          {...single({
            adjacent: { next: { href: '/posts/n', title: 'Newer' }, previous: null },
            categories: 'News',
            commentsSlot: <section id="cs">Comments</section>,
            date: 'March 4, 2025',
            hero: { alt: 'H', url: '/h.png' },
            post: post({ excerpt: 'Standfirst text', layout: pageLayout, publishedAt: '2025-03-04T12:00:00.000Z', title: 'Story' }),
            readingTime: '4 min read',
          })}
        />,
      ),
    )
    expect(doc.querySelector('.ooo-kicker')!.textContent).toBe('News')
    expect(doc.querySelector('h1')!.textContent).toBe('Story')
    expect(doc.querySelector('.dek')!.textContent).toBe('Standfirst text')
    expect(doc.querySelector('.meta-line time')!.getAttribute('datetime')).toBe('2025-03-04T12:00:00.000Z')
    expect(doc.querySelector('.meta-line')!.textContent).toContain('Ann')
    expect(doc.querySelector('.meta-line')!.textContent).toContain('4 min read')
    expect(doc.querySelector('figure img')!.getAttribute('src')).toBe('/h.png')
    expect(doc.querySelector('.ooo-article-body')!.textContent).toContain('Callout text')
    expect(doc.querySelector('nav.post-navigation a[rel="next"]')).not.toBeNull()
    expect(doc.querySelector('#cs')).not.toBeNull()
  })

  it('Single: shows Unpublished, 1 min fallback and draft placeholders only for drafts', () => {
    const bare = parseHtml(renderHtml(<OooSingle {...single({ post: post({ layout: [] }) })} />))
    expect(bare.querySelector('.meta-line')!.textContent).toContain('Unpublished')
    expect(bare.querySelector('.meta-line')!.textContent).toContain('1 min')
    expect(bare.querySelector('.dek')).toBeNull()
    expect(bare.querySelector('.hero-empty')).toBeNull()
    expect(bare.querySelector('.ooo-kicker')).toBeNull()
    const draft = parseHtml(renderHtml(<OooSingle {...single({ isDraft: true, post: post({ layout: [] }) })} />))
    expect(draft.querySelector('.dek')!.textContent).toBe('Standfirst')
    expect(draft.querySelector('.hero-empty')!.textContent).toBe('Hero image')
    expect(draft.querySelector('.ooo-article-body .dek')!.textContent).toBe('Body')
  })

  it('Single: renders rich content when there is no layout', () => {
    const content = {
      root: {
        children: [{ children: [{ detail: 0, format: 0, mode: 'normal', style: '', text: 'Rich words', type: 'text', version: 1 }], direction: 'ltr', format: '', indent: 0, type: 'paragraph', version: 1 }],
        direction: 'ltr',
        format: '',
        indent: 0,
        type: 'root',
        version: 1,
      },
    }
    const doc = parseHtml(renderHtml(<OooSingle {...single({ post: post({ content: content as never, layout: [] }) })} />))
    expect(doc.querySelector('.ooo-article-body')!.textContent).toContain('Rich words')
  })
})

describe('magazine Card parts', () => {
  it('Byline renders a time element, or nothing without a date', () => {
    const doc = parseHtml(renderHtml(<Byline post={post({ publishedAt: '2025-03-04T12:00:00.000Z' })} settings={settings} />))
    expect(doc.querySelector('time')!.textContent).toBe('March 4, 2025')
    const none = parseHtml(renderHtml(<Byline post={post({ publishedAt: null })} settings={settings} />))
    expect(none.querySelector('time')).toBeNull()
  })

  it('Card: category kicker, excerpt, lazy image; lead is eager and large', () => {
    const cat = { id: 1, name: 'Travel', slug: 'travel' } as never
    const p = post({ categories: [cat], excerpt: 'Ex', hero: media() })
    const card = parseHtml(renderHtml(<MagCard post={p} settings={settings} />))
    expect(card.querySelector('a')!.className).toBe('mag-card')
    expect(card.querySelector('.mag-kicker')!.textContent).toBe('Travel')
    expect(card.querySelector('.mag-excerpt')!.textContent).toBe('Ex')
    expect(card.querySelector('img')!.getAttribute('loading')).toBe('lazy')
    expect(card.querySelector('img')!.getAttribute('src')).toBe('/media/p-medium.png')
    const lead = parseHtml(renderHtml(<MagCard lead post={p} settings={settings} />))
    expect(lead.querySelector('a')!.className).toBe('mag-card mag-card--lead')
    expect(lead.querySelector('img')!.getAttribute('loading')).toBe('eager')
    expect(lead.querySelector('img')!.getAttribute('src')).toBe('/media/p-large.png')
  })

  it('Card: placeholder, no kicker, and protected posts hide the excerpt', () => {
    const doc = parseHtml(renderHtml(<MagCard post={post({ excerpt: 'Hide me', title: 'Vault', visibility: 'password' })} settings={settings} />))
    expect(doc.querySelector('.mag-card-placeholder')).not.toBeNull()
    expect(doc.querySelector('.mag-kicker')).toBeNull()
    expect(doc.querySelector('.mag-excerpt')).toBeNull()
    expect(doc.querySelector('h2')!.textContent).toBe('Protected: Vault')
  })
})

describe('magazine Layout and blocks', () => {
  it('renders the masthead with every optional part', () => {
    const doc = parseHtml(
      renderHtml(
        <MagLayout
          {...chrome({
            footerText: 'Foot',
            headerMenu: menu(['news']),
            logo: { alt: 'L', url: '/l.png' },
            showAdminLink: true,
            showTaglineInHeader: true,
            tagline: 'Tag',
          })}
          showSearch
        />,
      ),
    )
    expect(doc.querySelector('img.site-logo')!.getAttribute('alt')).toBe('L')
    expect(doc.querySelector('.site-tagline')!.textContent).toBe('Tag')
    expect(doc.querySelector('.site-header a[href="/news"]')).not.toBeNull()
    expect(doc.querySelector('.site-header form')).not.toBeNull()
    expect(doc.querySelector('.site-footer-meta a')!.getAttribute('href')).toBe('/admin')
  })

  it('renders a minimal masthead without menu, search or extras', () => {
    const doc = parseHtml(renderHtml(<MagLayout {...chrome()} />))
    expect(doc.querySelector('.site-header nav')).toBeNull()
    expect(doc.querySelector('.site-logo')).toBeNull()
    expect(doc.querySelector('.site-footer-meta p')).toBeNull()
    expect(doc.querySelector('main#content #child')).not.toBeNull()
  })

  it('pull quote renders quote and optional attribution', () => {
    const PullQuote = magazineBlocks.pullQuote
    const withAttr = parseHtml(renderHtml(<PullQuote block={{ attribution: 'Someone', blockType: 'pullQuote', quote: 'Be bold' }} dropCap={false} index={0} path="layout.0" />))
    expect(withAttr.querySelector('blockquote.pull-quote--magazine p')!.textContent).toBe('Be bold')
    expect(withAttr.querySelector('footer')!.textContent).toBe('Someone')
    const without = parseHtml(renderHtml(<PullQuote block={{ blockType: 'pullQuote', quote: 'Only' }} dropCap={false} index={0} path="layout.0" />))
    expect(without.querySelector('footer')).toBeNull()
  })
})

describe('magazine templates', () => {
  const base = { blocks: magBlocks, isDraft: false, settings }
  const layout = [{ blockType: 'pullQuote', id: 'q', quote: 'Quote here' }] as never

  it('Home: lead card over a grid, or nothing for an empty list', () => {
    const doc = parseHtml(renderHtml(<MagHome {...base} heading={{ href: '/blog', text: 'Blog' }} pagination={pagination} posts={[post(), post(), post()]} />))
    expect(doc.querySelector('h1 a')!.getAttribute('href')).toBe('/blog')
    expect(doc.querySelectorAll('a.mag-card--lead')).toHaveLength(1)
    expect(doc.querySelectorAll('section.mag-grid .mag-card')).toHaveLength(2)
    const empty = parseHtml(renderHtml(<MagHome {...base} heading={{ href: '/', text: 'B' }} pagination={null} posts={[]} />))
    expect(empty.querySelector('.mag-card')).toBeNull()
    expect(empty.querySelector('.mag-grid')).toBeNull()
    const solo = parseHtml(renderHtml(<MagHome {...base} heading={{ href: '/', text: 'B' }} pagination={null} posts={[post()]} />))
    expect(solo.querySelector('.mag-grid')).toBeNull()
  })

  it('Archive: avatar, description, cards and empty state', () => {
    const doc = parseHtml(
      renderHtml(
        <MagArchive
          {...base}
          author={{ avatar: { alt: 'Ann', height: 1, url: '/a.png', width: 1 }, name: 'Ann' } as never}
          description="Bio"
          kind="author"
          label="Author"
          pagination={null}
          posts={[post(), post()]}
          title="Ann"
        />,
      ),
    )
    expect(doc.querySelector('.mag-archive')!.className).toContain('archive-author')
    expect(doc.querySelector('img.mag-avatar')!.getAttribute('alt')).toBe('Ann')
    expect(doc.querySelector('.mag-archive-header .mag-excerpt')!.textContent).toBe('Bio')
    expect(doc.querySelectorAll('.mag-grid .mag-card')).toHaveLength(2)
    const empty = parseHtml(renderHtml(<MagArchive {...base} kind="category" label="Category" pagination={null} posts={[]} title="Empty" />))
    expect(empty.querySelector('.mag-excerpt')!.textContent).toBe('No posts found here yet.')
    expect(empty.querySelector('img')).toBeNull()
    const blankAlt = parseHtml(renderHtml(<MagArchive {...base} author={{ avatar: { alt: '', url: '/a.png' }, name: 'A' } as never} kind="author" label="Author" pagination={null} posts={[]} title="A" />))
    expect(blankAlt.querySelector('img')!.getAttribute('alt')).toBe('')
  })

  it('Search: states for no query, no results, results and counts', () => {
    const results = [
      { date: '2025-03-04T12:00:00.000Z', excerpt: 'Ex', href: '/posts/a', id: 'p1', protected: false, title: 'Alpha', type: 'post' },
      { date: null, excerpt: '', href: '/about', id: 'g1', protected: true, title: 'About', type: 'page' },
    ] as never
    const blank = parseHtml(renderHtml(<MagSearch {...base} pagination={null} query="" results={[]} totalResults={0} />))
    expect(blank.querySelector('h1')!.textContent).toBe('Search')
    expect(blank.querySelector('.mag-grid')).toBeNull()
    const hit = parseHtml(renderHtml(<MagSearch {...base} pagination={null} query="a" results={results} totalResults={2} />))
    expect(hit.querySelector('.mag-excerpt')!.textContent).toBe('2 results')
    const cards = [...hit.querySelectorAll('a.mag-card')]
    expect(cards[0].querySelector('time')!.textContent).toBe('March 4, 2025')
    expect(cards[0].querySelector('.mag-kicker')!.textContent).toBe('Post')
    expect(cards[1].querySelector('h2')!.textContent).toBe('Protected: About')
    expect(cards[1].querySelector('.mag-kicker')!.textContent).toBe('Page')
    expect(cards[1].querySelector('time')).toBeNull()
    const one = parseHtml(renderHtml(<MagSearch {...base} pagination={null} query="a" results={[results[0]]} totalResults={1} />))
    expect(one.querySelector('.mag-archive-header .mag-excerpt')!.textContent).toBe('1 result')
    const none = parseHtml(renderHtml(<MagSearch {...base} pagination={null} query="q" results={[]} totalResults={0} />))
    expect(none.body.textContent).toContain('Nothing matched your search.')
  })

  it('WidePage: default fallback, hero, layout and draft body', () => {
    expect(renderHtml(<MagWidePage {...base} hero={null} page={null} />)).not.toContain('mag-article')
    const page = { id: 3, layout, title: 'Feature' } as never
    const doc = parseHtml(renderHtml(<MagWidePage {...base} hero={{ alt: 'h', url: '/h.png' }} page={page} />))
    expect(doc.querySelector('article')!.getAttribute('data-template')).toBe('wide')
    expect(doc.querySelector('figure.mag-hero img')!.getAttribute('src')).toBe('/h.png')
    expect(doc.querySelector('.pull-quote--magazine')!.textContent).toContain('Quote here')
    const empty = { id: 4, layout: [], title: 'E' } as never
    expect(parseHtml(renderHtml(<MagWidePage {...base} hero={null} isDraft page={empty} />)).querySelector('.dek')!.textContent).toBe('Body')
    expect(parseHtml(renderHtml(<MagWidePage {...base} hero={null} page={empty} />)).querySelector('.dek')).toBeNull()
    expect(parseHtml(renderHtml(<MagWidePage {...base} hero={null} page={{ id: 5, title: 'N' } as never} />)).querySelector('figure')).toBeNull()
  })

  const single = (over: Record<string, unknown> = {}) =>
    ({
      ...base,
      author: 'Ann',
      categories: null,
      date: null,
      hero: null,
      post: post({ layout }),
      readingTime: null,
      ...over,
    }) as unknown as SingleTemplateProps

  it('Single: delegates for missing and locked posts', () => {
    expect(renderHtml(<MagSingle {...single({ post: null })} />)).toContain('Draft preview')
    expect(renderHtml(<MagSingle {...single({ locked: { action: async () => {}, failed: false } })} />)).toContain('post-locked')
  })

  it('Single: full article with kicker, standfirst, hero, themed pull quote, navigation', () => {
    const doc = parseHtml(
      renderHtml(
        <MagSingle
          {...single({
            adjacent: { next: null, previous: { href: '/posts/o', title: 'Older' } },
            categories: 'Travel',
            commentsSlot: <div id="cs" />,
            date: 'March 4, 2025',
            hero: { alt: 'H', url: '/h.png' },
            post: post({ excerpt: 'Dek', layout, publishedAt: '2025-03-04T12:00:00.000Z' }),
            readingTime: '2 min read',
          })}
        />,
      ),
    )
    expect(doc.querySelector('.mag-kicker')!.textContent).toBe('Travel')
    expect(doc.querySelector('.dek')!.textContent).toBe('Dek')
    expect(doc.querySelector('figure.mag-hero img')!.getAttribute('src')).toBe('/h.png')
    expect(doc.querySelector('.mag-article-body .pull-quote--magazine')).not.toBeNull()
    expect(doc.querySelector('.meta-line')!.textContent).toContain('2 min read')
    expect(doc.querySelector('a[rel="prev"]')).not.toBeNull()
    expect(doc.querySelector('#cs')).not.toBeNull()
  })

  it('Single: unpublished fallbacks and draft placeholders', () => {
    const bare = parseHtml(renderHtml(<MagSingle {...single({ post: post({ layout: [] }) })} />))
    expect(bare.querySelector('.meta-line')!.textContent).toContain('Unpublished')
    expect(bare.querySelector('.meta-line')!.textContent).toContain('1 min')
    expect(bare.querySelector('.hero-empty')).toBeNull()
    expect(bare.querySelector('.dek')).toBeNull()
    const draft = parseHtml(renderHtml(<MagSingle {...single({ isDraft: true, post: post({ layout: [] }) })} />))
    expect(draft.querySelector('.hero-empty')!.textContent).toBe('Hero image')
    expect(draft.querySelectorAll('.dek')[0].textContent).toBe('Standfirst')
    expect(draft.querySelector('.mag-article-body .dek')!.textContent).toBe('Body')
  })

  it('Single: renders rich content without a layout', () => {
    const content = {
      root: {
        children: [{ children: [{ detail: 0, format: 0, mode: 'normal', style: '', text: 'Magazine words', type: 'text', version: 1 }], direction: 'ltr', format: '', indent: 0, type: 'paragraph', version: 1 }],
        direction: 'ltr',
        format: '',
        indent: 0,
        type: 'root',
        version: 1,
      },
    }
    const html = renderHtml(<MagSingle {...single({ post: post({ content: content as never, layout: [] }) })} />)
    expect(textOf(html)).toContain('Magazine words')
  })
})

describe('renderServer sanity', () => {
  it('renders the ooo Home through renderServer too', async () => {
    const html = await renderServer(OooHome, { blocks, heading: { href: '/', text: 'X' }, isDraft: false, pagination: null, posts: [], settings } as never)
    expect(html).toContain('ooo-home')
  })
})

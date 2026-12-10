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
import { themes } from '@/themes/registry.generated'
import { resolveTheme } from '@/themes/resolveTheme'

import type { SingleTemplateProps } from '@/themes/contract'

import { parseHtml, renderHtml, textOf } from '../helpers/render'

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


import '../helpers/nextMocks'

import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Media, Post } from '@/payload-types'

const latest = vi.hoisted(() => ({ posts: [] as unknown[], blocks: [] as unknown[] }))
vi.mock('@/frontend/LatestPostsQuery', () => ({
  LatestPostsQuery: ({ block, children }: { block: unknown; children: (posts: unknown[]) => React.ReactNode }) => {
    latest.blocks.push(block)
    return <>{children(latest.posts)}</>
  },
}))

import type { SingleTemplateProps } from '@/themes/contract'
import { oooBlocks } from '@/themes/ooo/blocks'
import { LeadStory, Tile } from '@/themes/ooo/Card'
import { ArrowDownIcon, ArrowIcon, SearchIcon, SparkleIcon } from '@/themes/ooo/icons'
import { isUtilityItem, Layout as OooLayout } from '@/themes/ooo/Layout'
import manifest from '@/themes/ooo/manifest'
import { Archive as OooArchive } from '@/themes/ooo/templates/Archive'
import { Home as OooHome } from '@/themes/ooo/templates/Home'
import { NotFound as OooNotFound } from '@/themes/ooo/templates/NotFound'
import { WidePage as OooWidePage } from '@/themes/ooo/templates/Page'
import { Search as OooSearch } from '@/themes/ooo/templates/Search'
import { Single as OooSingle } from '@/themes/ooo/templates/Single'
import { Wordmark } from '@/themes/ooo/Wordmark'
import { themes } from '@/themes/registry.generated'
import { resolveTheme } from '@/themes/resolveTheme'

import { parseHtml, renderHtml, renderServer } from '../helpers/render'

const blocks = resolveTheme('ooo', themes).blocks
const settings = { dateFormat: 'long', language: 'en', timezone: 'UTC' } as never

beforeEach(() => {
  latest.posts = []
  latest.blocks = []
})

function media(over: Partial<Media> = {}): Media {
  return {
    alt: 'A photo',
    createdAt: '2025-01-01T00:00:00.000Z',
    filename: 'p.png',
    height: 1000,
    id: 1,
    updatedAt: '2025-01-01T00:00:00.000Z',
    url: '/media/p.png',
    width: 2000,
    sizes: {
      large: { height: 640, url: '/media/p-large.png', width: 1280 },
      medium: { height: 384, url: '/media/p-medium.png', width: 768 },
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

const link = (label: string, appearance: 'button' | 'link' = 'link') => ({
  appearance,
  href: `/${label.toLowerCase()}`,
  icon: null,
  id: label,
  kind: 'link',
  label,
  newTab: false,
})
const menu = (items: unknown[] = []) => ({ items, topLevelIcons: 'hide' }) as never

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

const pagination = (page = 1) =>
  ({
    next: '/journal/page/2',
    page,
    pages: [
      { current: page === 1, href: '/journal', kind: 'page', n: 1 },
      { current: page === 2, href: '/journal/page/2', kind: 'page', n: 2 },
    ],
    prev: null,
    totalPages: 2,
  }) as never

const block = <T extends keyof typeof oooBlocks>(type: T, data: Record<string, unknown>, index = 0) => {
  const Renderer = oooBlocks[type] as unknown as React.ComponentType<Record<string, unknown>>
  return renderServer(Renderer as never, { block: { blockType: type, ...data }, blocks, dropCap: false, index, path: `layout.${index}` } as never)
}

describe('ooo manifest', () => {
  it('is a data-only child of base with the new design defaults', () => {
    expect(manifest.parent).toBe('base')
    expect(manifest.version).toBe('2.0.0')
    const config = (manifest.appearanceDefaults as unknown as { themeConfiguration: Record<string, Record<string, unknown>> }).themeConfiguration
    expect(config.componentStyles.navbarStyle).toBe('transparent')
    expect(config.componentStyles.footerStyle).toBe('dark')
    expect(config.typography.headingFont).toBe('Playfair Display')
    expect(config.lightMode.background).toBe('#FAF8F4')
  })
})

describe('ooo icons and wordmark', () => {
  it('renders decorative currentColor icons', () => {
    for (const Icon of [ArrowIcon, ArrowDownIcon, SearchIcon, SparkleIcon]) {
      const svg = parseHtml(renderHtml(<Icon />)).querySelector('svg')!
      expect(svg.getAttribute('aria-hidden')).toBe('true')
      expect(svg.getAttribute('class')).toMatch(/^ooo-icon /)
    }
    expect(renderHtml(<ArrowIcon className="x" />)).toContain('class="x"')
  })

  it('draws three rings with tintable centre dots', () => {
    const doc = parseHtml(renderHtml(<Wordmark />))
    expect(doc.querySelectorAll('.ooo-mark-ring')).toHaveLength(3)
    expect(doc.querySelectorAll('.ooo-mark-dot')).toHaveLength(3)
    expect(doc.querySelector('svg')!.getAttribute('class')).toBe('ooo-wordmark')
  })
})

describe('ooo Layout', () => {
  it('uses the wordmark without a logo and keeps the site title as text', () => {
    const doc = parseHtml(renderHtml(<OooLayout {...chrome()} />))
    expect(doc.querySelector('a.skip-link')!.getAttribute('href')).toBe('#content')
    expect(doc.querySelector('header.site-header')!.hasAttribute('data-ooo-header')).toBe(true)
    expect(doc.querySelector('.ooo-masthead-backdrop')!.getAttribute('aria-hidden')).toBe('true')
    expect(doc.querySelector('.site-title a .ooo-wordmark')).not.toBeNull()
    expect(doc.querySelector('.site-title a .screen-reader-text')!.textContent).toBe('My Site')
    expect(doc.querySelector('main#content #child')).not.toBeNull()
    expect(doc.querySelector('.site-tagline')).toBeNull()
    expect(doc.querySelector('.site-menu')).toBeNull()
    expect(doc.querySelector('.ooo-sections')).toBeNull()
    expect(doc.querySelector('.ooo-utility')).toBeNull()
    expect(doc.querySelector('.ooo-icon-link')).toBeNull()
    expect(doc.querySelector('.ooo-footer-tagline')).toBeNull()
    expect(doc.querySelector('.site-footer-meta a')).toBeNull()
  })

  it('splits button items into utility links, the rest into the section row, all in the menu panel', () => {
    const items = [link('Hotels'), link('Video'), link('Subscribe', 'button')]
    const doc = parseHtml(
      renderHtml(
        <OooLayout
          {...chrome({
            footerMenu: menu([link('Privacy')]),
            footerText: 'Copyright',
            headerMenu: menu(items),
            logo: { alt: 'Logo', url: '/logo.png' },
            showAdminLink: true,
            showTaglineInHeader: true,
            tagline: 'A tagline',
          })}
          showSearch
        />,
      ),
    )
    expect(doc.querySelector('.site-title img.site-logo')!.getAttribute('src')).toBe('/logo.png')
    expect(doc.querySelector('.ooo-footer-mark img.site-logo')).not.toBeNull()
    expect(doc.querySelector('.site-tagline')!.textContent).toBe('A tagline')
    expect(doc.querySelector('.ooo-footer-tagline')!.textContent).toBe('A tagline')
    expect([...doc.querySelectorAll('.ooo-sections a')].map((a) => a.textContent)).toEqual(['Hotels', 'Video'])
    expect([...doc.querySelectorAll('.ooo-utility a')].map((a) => a.textContent)).toEqual(['Subscribe'])
    expect(doc.querySelectorAll('.site-menu-panel .site-nav a')).toHaveLength(3)
    expect(doc.querySelector('.site-menu-panel form[role="search"]')).not.toBeNull()
    expect(doc.querySelector('.site-menu')!.getAttribute('data-toggle-style')).toBe('icon-label')
    expect(doc.querySelector('a.ooo-icon-link')!.getAttribute('href')).toBe('/search')
    expect(doc.querySelector('.site-footer a[href="/privacy"]')).not.toBeNull()
    expect(doc.querySelector('.site-footer-meta p')!.textContent).toBe('Copyright')
    expect(doc.querySelector('.site-footer-meta a')!.getAttribute('href')).toBe('/admin')
  })

  it('shows the menu for search alone and skips the tagline when empty', () => {
    const doc = parseHtml(renderHtml(<OooLayout {...chrome({ showTaglineInHeader: true })} showSearch />))
    expect(doc.querySelector('.site-menu-panel form')).not.toBeNull()
    expect(doc.querySelector('.site-tagline')).toBeNull()
  })

  it('isUtilityItem only matches links styled as buttons', () => {
    expect(isUtilityItem(link('A', 'button') as never)).toBe(true)
    expect(isUtilityItem(link('A') as never)).toBe(false)
    expect(isUtilityItem({ id: 'd', items: [], kind: 'dropdown', label: 'D' } as never)).toBe(false)
  })
})

describe('ooo Card', () => {
  it('Tile: label from the first category, srcset, excerpt on demand, arrow', () => {
    const p = post({ categories: [{ id: 1, name: 'Hotels', slug: 'hotels' } as never], excerpt: 'Short text', hero: media(), slug: 'stay', title: 'Stay' })
    const doc = parseHtml(renderHtml(<Tile excerpt index={2} post={p} />))
    const a = doc.querySelector('a.ooo-tile')!
    expect(a.getAttribute('href')).toBe('/posts/stay')
    expect(a.hasAttribute('data-card')).toBe(true)
    expect(a.getAttribute('style')).toContain('--i:2')
    expect(a.querySelector('.ooo-eyebrow')!.textContent).toBe('Hotels')
    expect(a.querySelector('h3.ooo-tile-title')!.textContent).toBe('Stay')
    expect(a.querySelector('.ooo-tile-excerpt')!.textContent).toBe('Short text')
    const img = a.querySelector('img')!
    expect(img.getAttribute('src')).toBe('/media/p-medium.png')
    expect(img.getAttribute('srcset')).toBe('/media/p-medium.png 768w, /media/p-large.png 1280w, /media/p.png 2000w')
    expect(img.getAttribute('loading')).toBe('lazy')
  })

  it('Tile: placeholder, no label, protected title without excerpt, h2 level', () => {
    const doc = parseHtml(renderHtml(<Tile excerpt level="h2" post={post({ excerpt: 'Hide', title: 'Vault', visibility: 'password' })} />))
    expect(doc.querySelector('.ooo-placeholder')).not.toBeNull()
    expect(doc.querySelector('.ooo-eyebrow')).toBeNull()
    expect(doc.querySelector('h2')!.textContent).toBe('Protected: Vault')
    expect(doc.querySelector('.ooo-tile-excerpt')).toBeNull()
    expect(parseHtml(renderHtml(<Tile post={post({ excerpt: 'Ex' })} />)).querySelector('.ooo-tile-excerpt')).toBeNull()
  })

  it('LeadStory: large image, date and excerpt, or the protected fallback', () => {
    const p = post({ excerpt: 'Dek', hero: media(), slug: 'lead', title: 'Lead' })
    const doc = parseHtml(renderHtml(<LeadStory post={p} settings={settings} />))
    expect(doc.querySelector('a.ooo-lead')!.getAttribute('href')).toBe('/posts/lead')
    expect(doc.querySelector('img')!.getAttribute('src')).toBe('/media/p-large.png')
    expect(doc.querySelector('img')!.getAttribute('fetchpriority')).toBe('high')
    expect(doc.querySelector('time')!.textContent).toBe('March 4, 2025')
    expect(doc.querySelector('.ooo-lead-excerpt')!.textContent).toBe('Dek')
    const locked = parseHtml(renderHtml(<LeadStory post={post({ excerpt: 'X', publishedAt: null, title: 'L', visibility: 'password' })} settings={settings} />))
    expect(locked.querySelector('.ooo-placeholder')).not.toBeNull()
    expect(locked.querySelector('.ooo-lead-excerpt')).toBeNull()
    expect(locked.querySelector('time')).toBeNull()
    expect(locked.querySelector('h2')!.textContent).toBe('Protected: L')
  })
})

describe('ooo blocks', () => {
  it('hero: eager priority image with srcset, split headline, ask bar, caption and scroll cue', async () => {
    const doc = parseHtml(
      await block('hero', {
        caption: 'The Resort\n 25.3° N ',
        eyebrow: 'The Issue',
        headline: 'Slow light  here',
        height: 'tall',
        image: media(),
        searchPlaceholder: 'Where to?',
        standfirst: 'Standfirst',
      }),
    )
    const hero = doc.querySelector('section.ooo-hero')!
    expect(hero.getAttribute('data-height')).toBe('tall')
    const img = hero.querySelector('img.ooo-hero-img')!
    expect(img.getAttribute('fetchpriority')).toBe('high')
    expect(img.getAttribute('loading')).toBe('eager')
    expect(img.getAttribute('sizes')).toBe('100vw')
    expect(img.getAttribute('srcset')).toContain('/media/p.png 2000w')
    expect([...hero.querySelectorAll('.ooo-word')].map((w) => w.textContent)).toEqual(['Slow', 'light', 'here'])
    expect(hero.querySelector('.ooo-hero-title')!.textContent).toBe('Slow light here')
    expect(hero.querySelector('.ooo-hero-eyebrow')!.textContent).toBe('The Issue')
    expect(hero.querySelector('.ooo-hero-standfirst')!.textContent).toBe('Standfirst')
    const form = hero.querySelector('form.ooo-ask')!
    expect(form.getAttribute('action')).toBe('/search')
    expect(form.querySelector('input')!.getAttribute('name')).toBe('q')
    expect(form.querySelector('input')!.getAttribute('placeholder')).toBe('Where to?')
    expect(form.querySelector('button')!.hasAttribute('data-magnetic')).toBe(true)
    expect([...hero.querySelectorAll('.ooo-hero-caption span')].map((s) => s.textContent)).toEqual(['The Resort', '25.3° N'])
    expect(hero.querySelector('a.ooo-hero-cue')!.getAttribute('href')).toBe('#after-hero-0')
    expect(hero.querySelector('#after-hero-0')).not.toBeNull()
  })

  it('hero: optional parts off, lazy when not first, placeholder without an image', async () => {
    const doc = parseHtml(await block('hero', { showScrollCue: false, showSearch: false }, 3))
    expect(doc.querySelector('.ooo-hero')!.getAttribute('data-height')).toBe('screen')
    expect(doc.querySelector('.media-empty')!.textContent).toBe('Background image')
    expect(doc.querySelector('form')).toBeNull()
    expect(doc.querySelector('.ooo-hero-cue')).toBeNull()
    expect(doc.querySelector('.ooo-hero-title')).toBeNull()
    expect(doc.querySelector('.ooo-hero-caption')).toBeNull()
    const lazy = parseHtml(await block('hero', { image: media({ sizes: {} }) }, 2))
    expect(lazy.querySelector('img')!.getAttribute('loading')).toBe('lazy')
    expect(lazy.querySelector('img')!.hasAttribute('fetchpriority')).toBe(false)
    expect(lazy.querySelector('input')!.getAttribute('placeholder')).toBe('Where should we take you?')
  })

  it('featureCircles: linked circles with label, title and arrow; h2 titles without a heading', async () => {
    const doc = parseHtml(
      await block('featureCircles', {
        heading: 'In this edition',
        items: [
          { id: 'a', image: media(), label: 'Hotels', title: 'Sanctuary', url: '/category/hotels' },
          { id: 'b', title: 'Plain' },
        ],
      }),
    )
    expect(doc.querySelector('h2.ooo-circles-heading')!.textContent).toBe('In this edition')
    expect(doc.querySelector('.ooo-circles-list')!.getAttribute('data-count')).toBe('2')
    const [first, second] = [...doc.querySelectorAll('li.ooo-circle')]
    expect(first.querySelector('a.ooo-circle-link')!.getAttribute('href')).toBe('/category/hotels')
    expect(first.querySelector('h3')!.textContent).toBe('Sanctuary')
    expect(first.querySelector('.ooo-circle-label')!.textContent).toBe('Hotels')
    expect(first.querySelector('.ooo-circle-arrow')).not.toBeNull()
    expect(second.getAttribute('style')).toContain('--i:1')
    expect(second.querySelector('a')).toBeNull()
    expect(second.querySelector('div.ooo-circle-link .media-empty')).not.toBeNull()
    expect(second.querySelector('.ooo-circle-arrow')).toBeNull()
    const bare = parseHtml(await block('featureCircles', { items: [{ title: 'T' }, { label: 'Only label' }] }))
    expect(bare.querySelector('h2.ooo-circle-title')!.textContent).toBe('T')
    expect(bare.querySelectorAll('.ooo-circle-title')).toHaveLength(1)
    expect(parseHtml(await block('featureCircles', {})).querySelectorAll('li')).toHaveLength(0)
  })

  it('latestPosts: head with view-all link and tiles from the core query', async () => {
    latest.posts = [post({ title: 'One' }), post({ title: 'Two' })]
    const doc = parseHtml(await block('latestPosts', { eyebrow: 'Picks', heading: 'The Latest', limit: 2, viewAllUrl: '/journal' }))
    expect(latest.blocks[0]).toMatchObject({ blockType: 'latestPosts', limit: 2 })
    expect(doc.querySelector('.ooo-eyebrow')!.textContent).toBe('Picks')
    expect(doc.querySelector('h2.ooo-section-title')!.textContent).toBe('The Latest')
    const all = doc.querySelector('a.ooo-link-arrow')!
    expect(all.getAttribute('href')).toBe('/journal')
    expect(all.textContent).toBe('View all')
    expect(doc.querySelector('ul.ooo-tiles')!.getAttribute('data-count')).toBe('2')
    expect([...doc.querySelectorAll('.ooo-tile h3')].map((h) => h.textContent)).toEqual(['One', 'Two'])
  })

  it('latestPosts: no head when empty, h2 tiles, custom label and empty message', async () => {
    latest.posts = [post({ title: 'Solo' })]
    const headless = parseHtml(await block('latestPosts', {}))
    expect(headless.querySelector('.ooo-section-head')).toBeNull()
    expect(headless.querySelector('.ooo-tile h2')!.textContent).toBe('Solo')
    latest.posts = []
    const empty = parseHtml(await block('latestPosts', { viewAllLabel: 'Everything', viewAllUrl: '/all' }))
    expect(empty.querySelector('.ooo-link-arrow')!.textContent).toBe('Everything')
    expect(empty.querySelector('.ooo-empty')!.textContent).toBe('New stories are on their way.')
    const eyebrowOnly = parseHtml(await block('latestPosts', { eyebrow: 'E' }))
    expect(eyebrowOnly.querySelector('.ooo-section-title')).toBeNull()
    expect(eyebrowOnly.querySelector('.ooo-link-arrow')).toBeNull()
  })

  it('coverBanner: photograph, eyebrow, heading and a data-btn link', async () => {
    const doc = parseHtml(
      await block('coverBanner', { buttonText: 'Explore', buttonUrl: '/issue', eyebrow: 'The Magazine', heading: 'Deeper', image: media() }),
    )
    expect(doc.querySelector('section')!.className).toBe('ooo-cover ooo-cover--image')
    expect(doc.querySelector('img')!.getAttribute('loading')).toBe('lazy')
    expect(doc.querySelector('.ooo-eyebrow')!.textContent).toBe('The Magazine')
    expect(doc.querySelector('h2.ooo-cover-title')!.textContent).toBe('Deeper')
    const btn = doc.querySelector('a.ooo-cover-button')!
    expect(btn.getAttribute('href')).toBe('/issue')
    expect(btn.hasAttribute('data-btn')).toBe(true)
  })

  it('coverBanner: placeholder, button without a link, nothing optional', async () => {
    const doc = parseHtml(await block('coverBanner', { buttonText: 'Soon' }))
    expect(doc.querySelector('section')!.className).toBe('ooo-cover')
    expect(doc.querySelector('.media-empty')!.textContent).toBe('Cover image')
    expect(doc.querySelector('span.ooo-cover-button')!.textContent).toBe('Soon')
    const bare = parseHtml(await block('coverBanner', {}))
    expect(bare.querySelector('.ooo-cover-button')).toBeNull()
    expect(bare.querySelector('h2')).toBeNull()
    expect(bare.querySelector('.ooo-eyebrow')).toBeNull()
  })

  it('pullQuote: attribution in a paragraph, never a footer element', async () => {
    const doc = parseHtml(await block('pullQuote', { attribution: 'Someone', quote: 'Go slow' }))
    expect(doc.querySelector('blockquote p')!.textContent).toBe('Go slow')
    expect(doc.querySelector('.pull-quote-cite')!.textContent).toBe('Someone')
    expect(doc.querySelector('footer')).toBeNull()
    expect(parseHtml(await block('pullQuote', { quote: 'Only' })).querySelector('.pull-quote-cite')).toBeNull()
  })
})

describe('ooo templates', () => {
  const base = { blocks, isDraft: false, settings }

  it('Home (blog index): hidden site-title h1, display title, lead story, grid and pagination', () => {
    const posts = Array.from({ length: 4 }, (_, i) => post({ title: `H${i}` }))
    const doc = parseHtml(renderHtml(<OooHome {...base} heading={{ href: '/', text: 'My Site' }} pagination={pagination()} posts={posts} />))
    expect(doc.querySelector('h1.index-title a')!.textContent).toBe('My Site')
    expect(doc.querySelectorAll('h1')).toHaveLength(1)
    expect(doc.querySelector('p.ooo-page-title')!.textContent).toBe('The Journal')
    expect(doc.querySelector('.ooo-page-head .ooo-eyebrow')!.textContent).toBe('The latest stories')
    expect(doc.querySelectorAll('a.ooo-lead')).toHaveLength(1)
    expect(doc.querySelectorAll('section.ooo-tiles--grid a.ooo-tile')).toHaveLength(3)
    expect(doc.querySelector('nav.pagination a[href="/journal/page/2"]')).not.toBeNull()
    expect(doc.querySelector('.ooo-empty')).toBeNull()
  })

  it('Home (posts page): visible h1, no lead after page 1, empty message', () => {
    const later = parseHtml(renderHtml(<OooHome {...base} heading={{ href: '/journal', text: 'Journal' }} pagination={pagination(2)} posts={[post(), post()]} />))
    expect(later.querySelector('h1.ooo-page-title')!.textContent).toBe('Journal')
    expect(later.querySelector('.ooo-page-head .ooo-eyebrow')!.textContent).toBe('Page 2')
    expect(later.querySelector('.ooo-lead')).toBeNull()
    expect(later.querySelectorAll('.ooo-tile')).toHaveLength(2)
    const empty = parseHtml(renderHtml(<OooHome {...base} heading={{ href: '/journal', text: 'Journal' }} pagination={null} posts={[]} />))
    expect(empty.querySelector('.ooo-empty')!.textContent).toBe('New stories are on their way.')
    expect(empty.querySelector('.ooo-tiles')).toBeNull()
    const solo = parseHtml(renderHtml(<OooHome {...base} heading={{ href: '/', text: 'S' }} pagination={null} posts={[post()]} />))
    expect(solo.querySelector('.ooo-lead')).not.toBeNull()
    expect(solo.querySelector('.ooo-tiles')).toBeNull()
  })

  it('Archive: label, avatar, description and tiles, or the empty message', () => {
    const doc = parseHtml(
      renderHtml(
        <OooArchive
          {...base}
          author={{ avatar: { alt: '', height: 10, url: '/a.png', width: 10 }, name: 'Ann' } as never}
          description="About them"
          kind="author"
          label="Author"
          pagination={null}
          posts={[post(), post()]}
          title="Ann"
        />,
      ),
    )
    expect(doc.querySelector('.ooo-archive')!.className).toContain('archive-author')
    expect(doc.querySelector('.ooo-page-head .ooo-eyebrow')!.textContent).toBe('Author')
    expect(doc.querySelector('img.ooo-avatar')!.getAttribute('alt')).toBe('')
    expect(doc.querySelector('h1.archive-title')!.textContent).toBe('Ann')
    expect(doc.querySelector('.ooo-page-dek')!.textContent).toBe('About them')
    expect(doc.querySelectorAll('.ooo-tiles a.ooo-tile')).toHaveLength(2)
    const empty = parseHtml(renderHtml(<OooArchive {...base} kind="tag" label="Tag" pagination={null} posts={[]} title="Nothing" />))
    expect(empty.querySelector('.ooo-empty')!.textContent).toBe('No stories here yet.')
    expect(empty.querySelector('img, .ooo-page-dek')).toBeNull()
    const blankAlt = parseHtml(renderHtml(<OooArchive {...base} author={{ avatar: { url: '/a.png' }, name: 'A' } as never} kind="author" label="Author" pagination={null} posts={[]} title="A" />))
    expect(blankAlt.querySelector('img')!.getAttribute('alt')).toBe('')
  })

  it('Search: prompt without a query', () => {
    const doc = parseHtml(renderHtml(<OooSearch {...base} pagination={null} query="" results={[]} totalResults={0} />))
    expect(doc.querySelector('h1')!.textContent).toBe('Where should we take you?')
    expect(doc.querySelector('form#search-page-input, form input#search-page-input')).not.toBeNull()
    expect(doc.querySelector('.ooo-results, .ooo-empty, .ooo-page-dek')).toBeNull()
  })

  it('Search: ruled results with type labels, dates for posts, protected titles and counts', () => {
    const results = [
      { date: '2025-03-04T12:00:00.000Z', excerpt: 'Ex', href: '/posts/a', id: 'p1', protected: false, title: 'Alpha', type: 'post' },
      { date: null, excerpt: '', href: '/about', id: 'g1', protected: false, title: 'About', type: 'page' },
      { date: '2025-03-04T12:00:00.000Z', excerpt: '', href: '/posts/s', id: 'p2', protected: true, title: 'Sec', type: 'post' },
    ] as never
    const doc = parseHtml(renderHtml(<OooSearch {...base} pagination={null} query="al" results={results} totalResults={3} />))
    expect(doc.querySelector('h1')!.textContent).toBe('Results for “al”')
    expect(doc.querySelector('.ooo-page-dek')!.textContent).toBe('3 results')
    const rows = [...doc.querySelectorAll('a.ooo-result')]
    expect(rows.map((r) => r.querySelector('.ooo-eyebrow')!.textContent)).toEqual(['Story', 'Page', 'Story'])
    expect(rows[0].querySelector('time')!.textContent).toBe('March 4, 2025')
    expect(rows[0].querySelector('.ooo-result-excerpt')!.textContent).toBe('Ex')
    expect(rows[1].querySelector('time')).toBeNull()
    expect(rows[2].querySelector('h2')!.textContent).toBe('Protected: Sec')
    const one = parseHtml(renderHtml(<OooSearch {...base} pagination={null} query="al" results={[results[0]] as never} totalResults={1} />))
    expect(one.querySelector('.ooo-page-dek')!.textContent).toBe('1 result')
    const none = parseHtml(renderHtml(<OooSearch {...base} pagination={null} query="zz" results={[]} totalResults={0} />))
    expect(none.querySelector('.ooo-empty')!.textContent).toContain('Nothing matches')
  })

  it('NotFound: one h1, a search form and a way home', () => {
    const doc = parseHtml(renderHtml(<OooNotFound />))
    expect(doc.querySelectorAll('h1')).toHaveLength(1)
    expect(doc.querySelector('h1')!.textContent).toBe('This page is out of office.')
    expect(doc.querySelector('form[action="/search"]')).not.toBeNull()
    expect(doc.querySelector('a.ooo-link-arrow')!.getAttribute('href')).toBe('/')
  })

  const pageLayout = [{ blockType: 'callout', id: 'c1', text: 'Callout text', title: 'Heads up' }] as never

  it('WidePage: default fallback, title, hero, blocks, draft placeholder and front page title', () => {
    expect(renderHtml(<OooWidePage {...base} hero={null} page={null} />)).not.toContain('ooo-article')
    const page = { id: 7, layout: pageLayout, title: 'About us' } as never
    const doc = parseHtml(renderHtml(<OooWidePage {...base} hero={{ alt: 'Hero', height: 1, url: '/h.png', width: 2 }} page={page} />))
    expect(doc.querySelector('article')!.getAttribute('data-template')).toBe('wide')
    expect(doc.querySelector('h1.ooo-article-title')!.textContent).toBe('About us')
    expect(doc.querySelector('figure img')!.getAttribute('src')).toBe('/h.png')
    expect(doc.querySelector('.ooo-article-body')!.textContent).toContain('Callout text')
    const empty = { id: 8, layout: [], title: 'Empty' } as never
    expect(parseHtml(renderHtml(<OooWidePage {...base} hero={null} page={empty} />)).querySelector('.ooo-article-body')!.textContent).toBe('')
    expect(parseHtml(renderHtml(<OooWidePage {...base} hero={null} isDraft page={empty} />)).querySelector('.ooo-article-body .dek')!.textContent).toBe('Body')
    expect(parseHtml(renderHtml(<OooWidePage {...base} hero={null} page={{ id: 9, title: 'No layout' } as never} />)).querySelector('figure')).toBeNull()
    const front = parseHtml(renderHtml(<OooWidePage {...base} frontPage={{ siteTitle: 'My Site' }} hero={null} page={page} />))
    expect(front.querySelector('h1.index-title')!.textContent).toBe('My Site')
  })

  const single = (over: Record<string, unknown> = {}) =>
    ({ ...base, author: 'Ann', categories: null, date: null, hero: null, post: post({ layout: pageLayout, title: 'Story' }), readingTime: null, ...over }) as unknown as SingleTemplateProps

  it('Single: delegates to base for missing and locked posts', () => {
    expect(renderHtml(<OooSingle {...single({ post: null })} />)).toContain('Draft preview')
    const locked = renderHtml(<OooSingle {...single({ locked: { action: async () => {}, failed: true } })} />)
    expect(locked).toContain('post-locked')
  })

  it('Single: eyebrow, title, standfirst, meta line, priority hero, body, navigation and comments', () => {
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
    expect(doc.querySelector('.ooo-article-head .ooo-eyebrow')!.textContent).toBe('News')
    expect(doc.querySelector('h1.ooo-article-title')!.textContent).toBe('Story')
    expect(doc.querySelector('.dek')!.textContent).toBe('Standfirst text')
    expect(doc.querySelector('.meta-line time')!.getAttribute('datetime')).toBe('2025-03-04T12:00:00.000Z')
    expect(doc.querySelector('.meta-line')!.textContent).toContain('4 min read')
    expect(doc.querySelector('figure img')!.getAttribute('fetchpriority')).toBe('high')
    expect(doc.querySelector('.ooo-article-body')!.textContent).toContain('Callout text')
    expect(doc.querySelector('nav.post-navigation a[rel="next"]')).not.toBeNull()
    expect(doc.querySelector('#cs')).not.toBeNull()
  })

  it('Single: fallbacks and draft placeholders', () => {
    const bare = parseHtml(renderHtml(<OooSingle {...single({ post: post({ layout: [] }) })} />))
    expect(bare.querySelector('.meta-line')!.textContent).toContain('Unpublished')
    expect(bare.querySelector('.meta-line')!.textContent).toContain('1 min')
    expect(bare.querySelector('.dek, .hero-empty, .ooo-eyebrow')).toBeNull()
    const draft = parseHtml(renderHtml(<OooSingle {...single({ isDraft: true, post: post({ layout: [] }) })} />))
    expect(draft.querySelector('.dek')!.textContent).toBe('Standfirst')
    expect(draft.querySelector('.hero-empty')!.textContent).toBe('Hero image')
    expect(draft.querySelector('.ooo-article-body .dek')!.textContent).toBe('Body')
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
    const rich = parseHtml(renderHtml(<OooSingle {...single({ post: post({ content: content as never, layout: [] }) })} />))
    expect(rich.querySelector('.ooo-article-body')!.textContent).toContain('Rich words')
  })
})

describe('ooo theme registration', () => {
  it('resolves the ooo renderers and inherits the rest from base', () => {
    const theme = resolveTheme('ooo', themes)
    expect(theme.blocks.hero).toBe(oooBlocks.hero)
    expect(theme.blocks.latestPosts).toBe(oooBlocks.latestPosts)
    expect(theme.blocks.text).toBe(resolveTheme('base', themes).blocks.text)
    expect(theme.templates.notFound).toBe(OooNotFound)
    expect(theme.Layout).toBe(OooLayout)
  })
})

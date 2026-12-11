import '../helpers/nextMocks'

import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Media, Post } from '@/payload-types'

const latest = vi.hoisted(() => ({ posts: [] as unknown[] }))
vi.mock('@/frontend/LatestPostsQuery', () => ({
  LatestPostsQuery: ({ children }: { children: (posts: unknown[]) => React.ReactNode }) => <>{children(latest.posts)}</>,
}))

import { pageBlocks, patternBlocks, postBlocks } from '@/blocks'
import { CoverBanner } from '@/blocks/CoverBanner'
import { FeatureCircles } from '@/blocks/FeatureCircles'
import { Hero } from '@/blocks/Hero'
import { LatestPosts } from '@/blocks/LatestPosts'
import { baseBlocks } from '@/themes/base/blocks'
import { AskBar } from '@/themes/base/blocks/Landing'
import { captionLines, postHref, postTitle, primaryCategory } from '@/themes/base/postParts'
import { DefaultPage, LandingPage } from '@/themes/base/templates/Page'
import { mediaSrcSet } from '@/utilities/mediaSize'
import { buildSitemapEntries } from '@/utilities/seo'

import { parseHtml, renderHtml, renderServer } from '../helpers/render'

beforeEach(() => {
  latest.posts = []
})

const media = (over: Partial<Media> = {}) =>
  ({
    alt: 'Alt',
    height: 1000,
    id: 1,
    sizes: { large: { url: '/l.png', width: 1280 }, medium: { url: '/m.png', width: 768 }, og: { url: '/og.png', width: 1200 } },
    url: '/o.png',
    width: 2000,
    ...over,
  }) as Media

const render = (type: keyof typeof baseBlocks, block: Record<string, unknown>, index = 0) =>
  renderServer(baseBlocks[type] as never, { block: { blockType: type, ...block }, blocks: baseBlocks, dropCap: false, index, path: `layout.${index}` } as never)

describe('landing block configs', () => {
  it('registers the landing sections on pages only, after nothing is lost', () => {
    const slugs = (list: { slug: string }[]) => list.map((b) => b.slug)
    expect(slugs(pageBlocks).slice(0, 3)).toEqual(['hero', 'featureCircles', 'latestPosts'])
    expect(slugs(pageBlocks)).toEqual(expect.arrayContaining(slugs(postBlocks)))
    for (const slug of ['hero', 'featureCircles', 'latestPosts']) {
      expect(slugs(postBlocks)).not.toContain(slug)
      expect(slugs(patternBlocks)).not.toContain(slug)
    }
  })

  it('gives each block a label, the Sections group and a thumbnail', () => {
    for (const block of [Hero, FeatureCircles, LatestPosts]) {
      expect(block.admin?.group).toBe('Sections')
      expect(block.imageURL).toBe(`/blocks/${block.slug}.svg`)
      expect(typeof block.labels?.singular).toBe('string')
    }
    const names = (fields: unknown[]) => fields.map((f) => (f as { name: string }).name)
    expect(names(Hero.fields)).toEqual(['image', 'eyebrow', 'headline', 'standfirst', 'caption', 'showSearch', 'searchPlaceholder', 'showScrollCue', 'height'])
    expect(names(LatestPosts.fields)).toEqual(['eyebrow', 'heading', 'category', 'limit', 'viewAllLabel', 'viewAllUrl'])
    expect(names(CoverBanner.fields)).toContain('eyebrow')
    const items = FeatureCircles.fields.find((f) => (f as { name: string }).name === 'items') as { maxRows: number; fields: unknown[] }
    expect(items.maxRows).toBe(4)
    expect(names(items.fields)).toEqual(expect.arrayContaining(['image', 'label', 'title', 'url']))
    const placeholder = Hero.fields.find((f) => (f as { name: string }).name === 'searchPlaceholder') as { admin: { condition: (a: unknown, s: unknown) => boolean } }
    expect(placeholder.admin.condition({}, { showSearch: false })).toBe(false)
    expect(placeholder.admin.condition({}, {})).toBe(true)
  })
})

describe('post parts and image helpers', () => {
  it('titles, links, labels and caption lines', () => {
    expect(postTitle({ title: 'T', visibility: 'password' })).toBe('Protected: T')
    expect(postTitle({ title: 'T', visibility: 'public' })).toBe('T')
    expect(postHref({ slug: 'a' })).toBe('/posts/a')
    expect(primaryCategory({ categories: ['3', { id: '1', name: 'Hotels' } as never] })).toBe('Hotels')
    expect(primaryCategory({ categories: ['3'] })).toBeNull()
    expect(primaryCategory({})).toBeNull()
    expect(captionLines(' A \r\n\n B ')).toEqual(['A', 'B'])
    expect(captionLines(null)).toEqual([])
  })

  it('mediaSrcSet lists generated widths and the original, smallest first, without the og crop', () => {
    expect(mediaSrcSet(media())).toBe('/m.png 768w, /l.png 1280w, /o.png 2000w')
    expect(mediaSrcSet(media({ sizes: {}, width: 640 }))).toBe('/o.png 640w')
    expect(mediaSrcSet(media({ sizes: {}, url: null, width: null }))).toBeNull()
    expect(mediaSrcSet('4')).toBeNull()
    expect(mediaSrcSet(null)).toBeNull()
  })
})

describe('base landing renderers', () => {
  it('hero: image, copy, ask bar, caption and cue', async () => {
    const doc = parseHtml(await render('hero', { caption: 'Venue\nCoords', eyebrow: 'E', headline: 'Head', image: media(), standfirst: 'S' }))
    const section = doc.querySelector('section.hero-block')!
    expect(section.getAttribute('data-height')).toBe('screen')
    const img = section.querySelector('img.hero-block-image')!
    expect(img.getAttribute('fetchpriority')).toBe('high')
    expect(img.getAttribute('srcset')).toContain('/o.png 2000w')
    expect(section.querySelector('.hero-block-eyebrow')!.textContent).toBe('E')
    expect(section.querySelector('h2')!.textContent).toBe('Head')
    expect(section.querySelector('.hero-block-standfirst')!.textContent).toBe('S')
    expect(section.querySelector('form.ask-bar input')!.getAttribute('placeholder')).toBe('Where should we take you?')
    expect(section.querySelectorAll('.hero-block-caption span')).toHaveLength(2)
    expect(section.querySelector('a.hero-block-cue')!.getAttribute('href')).toBe('#after-hero-0')
  })

  it('hero: placeholder and nothing optional, lazy below the top', async () => {
    const doc = parseHtml(await render('hero', { height: 'tall', showScrollCue: false, showSearch: false }, 2))
    expect(doc.querySelector('section')!.getAttribute('data-height')).toBe('tall')
    expect(doc.querySelector('.media-empty')!.textContent).toBe('Background image')
    expect(doc.querySelector('form, h2, .hero-block-cue, .hero-block-caption, .hero-block-eyebrow, .hero-block-standfirst')).toBeNull()
    const lazy = parseHtml(await render('hero', { image: media({ sizes: {} }), searchPlaceholder: 'Go?' }, 1))
    expect(lazy.querySelector('img')!.getAttribute('loading')).toBe('lazy')
    expect(lazy.querySelector('input')!.getAttribute('placeholder')).toBe('Go?')
  })

  it('AskBar: a labelled GET search form', () => {
    const doc = parseHtml(renderHtml(<AskBar className="x" id="q1" path="layout.0" placeholder="Where?" />))
    expect(doc.querySelector('form.x')!.getAttribute('action')).toBe('/search')
    expect(doc.querySelector('label')!.getAttribute('for')).toBe('q1')
    expect(doc.querySelector('button[data-btn]')!.textContent).toBe('Search')
  })

  it('featureCircles: heading, linked and unlinked items', async () => {
    const doc = parseHtml(
      await render('featureCircles', { heading: 'Edit', items: [{ id: '1', image: media(), label: 'L', title: 'T', url: '/x' }, { title: 'U' }, {}] }),
    )
    expect(doc.querySelector('section.feature-circles > h2')!.textContent).toBe('Edit')
    const items = doc.querySelectorAll('li.feature-circle')
    expect(items[0].querySelector('a')!.getAttribute('href')).toBe('/x')
    expect(items[0].querySelector('h3')!.textContent).toBe('T')
    expect(items[0].querySelector('.feature-circle-label')!.textContent).toBe('L')
    expect(items[1].querySelector('a')).toBeNull()
    expect(items[1].querySelector('.media-empty')).not.toBeNull()
    expect(items[2].querySelector('h3, .feature-circle-label')).toBeNull()
    const noHeading = parseHtml(await render('featureCircles', { items: [{ title: 'T' }] }))
    expect(noHeading.querySelector('h2.feature-circle-title')!.textContent).toBe('T')
    expect(parseHtml(await render('featureCircles', {})).querySelectorAll('li')).toHaveLength(0)
  })

  it('latestPosts: head, cards with label and image, or the empty message', async () => {
    latest.posts = [
      { categories: [{ id: '1', name: 'Hotels' }], hero: media(), id: '1', slug: 'a', title: 'A' },
      { id: '2', slug: 'b', title: 'B', visibility: 'password' },
    ] as Post[]
    const doc = parseHtml(await render('latestPosts', { eyebrow: 'E', heading: 'H', viewAllUrl: '/journal' }))
    expect(doc.querySelector('.latest-posts-eyebrow')!.textContent).toBe('E')
    expect(doc.querySelector('.latest-posts-head h2')!.textContent).toBe('H')
    expect(doc.querySelector('a.latest-posts-all')!.textContent).toBe('View all')
    const cards = doc.querySelectorAll('a.latest-posts-card')
    expect(cards[0].getAttribute('href')).toBe('/posts/a')
    expect(cards[0].querySelector('.latest-posts-label')!.textContent).toBe('Hotels')
    expect(cards[0].querySelector('img')).not.toBeNull()
    expect(cards[1].querySelector('img, .latest-posts-label')).toBeNull()
    expect(cards[1].querySelector('.latest-posts-title')!.textContent).toBe('Protected: B')
    latest.posts = []
    const empty = parseHtml(await render('latestPosts', { viewAllLabel: 'All', viewAllUrl: '/x' }))
    expect(empty.querySelector('.latest-posts-all')!.textContent).toBe('All')
    expect(empty.querySelector('.latest-posts-empty')).not.toBeNull()
    expect(parseHtml(await render('latestPosts', {})).querySelector('.latest-posts-head')).toBeNull()
    expect(parseHtml(await render('latestPosts', { heading: 'Only' })).querySelector('.latest-posts-eyebrow, .latest-posts-all')).toBeNull()
  })

  it('coverBanner: optional eyebrow', async () => {
    expect(parseHtml(await render('coverBanner', { eyebrow: 'The Magazine', heading: 'H' })).querySelector('.cover-eyebrow')!.textContent).toBe('The Magazine')
    expect(parseHtml(await render('coverBanner', { heading: 'H' })).querySelector('.cover-eyebrow')).toBeNull()
  })
})

describe('front page title', () => {
  const page = { id: '3', layout: [], title: 'Home' } as never
  it('renders the site title as the hidden index h1 on the front page', () => {
    const doc = parseHtml(renderHtml(<LandingPage blocks={baseBlocks} frontPage={{ siteTitle: 'My Site' }} hero={null} isDraft={false} page={page} />))
    expect(doc.querySelectorAll('h1')).toHaveLength(1)
    expect(doc.querySelector('h1.index-title')!.textContent).toBe('My Site')
    expect(parseHtml(renderHtml(<DefaultPage blocks={baseBlocks} hero={null} isDraft={false} page={page} />)).querySelector('h1')!.textContent).toBe('Home')
  })
})

describe('sitemap front page', () => {
  it('leaves the static front page out (it is served at /)', () => {
    const entries = buildSitemapEntries({
      authors: [],
      base: 'https://x.test',
      categories: [],
      frontPageId: '5',
      pages: [
        { _status: 'published', id: '5', slug: 'home' },
        { _status: 'published', id: '6', slug: 'journal' },
      ],
      posts: [],
      tags: [],
    })
    const urls = entries.map((e) => e.url)
    expect(urls).toContain('https://x.test/journal')
    expect(urls).not.toContain('https://x.test/home')
    expect(urls).toContain('https://x.test/')
  })
})

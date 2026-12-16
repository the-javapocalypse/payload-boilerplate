import { describe, expect, it } from 'vitest'

import { buildBody, dedupeKeyFor, fallbackSlug, pickNewest, publishedAtFor, slugFor } from '@/feeds/map'
import { extractOgImage, imageCandidateOrder } from '@/feeds/images'
import type { FeedItem } from '@/feeds/parse'

const item = (extra: Partial<FeedItem> = {}): FeedItem => ({
  author: null,
  contentHtml: '<p>Full body.</p>',
  guid: 'g1',
  imageCandidates: [],
  link: 'https://example.test/a',
  publishedAt: new Date('2024-01-01T00:00:00Z'),
  summaryHtml: 'The summary.',
  title: 'A title',
  ...extra,
})

describe('dedupeKeyFor', () => {
  it('uses the guid, falling back to the link', () => {
    expect(dedupeKeyFor(item(), 'guid')).toBe('g1')
    expect(dedupeKeyFor(item({ guid: null }), 'guid')).toBe('https://example.test/a')
  })
  it('link mode ignores the guid', () => {
    expect(dedupeKeyFor(item(), 'link')).toBe('https://example.test/a')
  })
  it('returns null when nothing identifies the item', () => {
    expect(dedupeKeyFor(item({ guid: null, link: null }), 'guid')).toBeNull()
    expect(dedupeKeyFor(item({ guid: '  ', link: null }), 'guid')).toBeNull()
  })
})

describe('pickNewest', () => {
  it('sorts by date descending, undated after dated, and caps', () => {
    const a = item({ guid: 'a', publishedAt: new Date('2024-01-01') })
    const b = item({ guid: 'b', publishedAt: new Date('2024-03-01') })
    const c = item({ guid: 'c', publishedAt: null })
    const d = item({ guid: 'd', publishedAt: null })
    expect(pickNewest([a, c, b, d], 10).map((i) => i.guid)).toEqual(['b', 'a', 'c', 'd'])
    expect(pickNewest([a, c, b, d], 2).map((i) => i.guid)).toEqual(['b', 'a'])
  })
})

describe('buildBody', () => {
  const base = { appendSourceLink: false, contentMode: 'full' as const, excerptLength: 300 }
  it('full mode prefers content and takes the excerpt from the summary', () => {
    const out = buildBody(item(), base)
    expect(out.bodyHtml).toBe('<p>Full body.</p>')
    expect(out.excerpt).toBe('The summary.')
  })
  it('full mode falls back to the summary', () => {
    expect(buildBody(item({ contentHtml: '' }), base).bodyHtml).toBe('The summary.')
  })
  it('excerpt mode uses the summary and a "Read the original" link', () => {
    const out = buildBody(item(), { ...base, contentMode: 'excerpt' })
    expect(out.bodyHtml).toContain('The summary.')
    expect(out.bodyHtml).toContain('href="https://example.test/a"')
    expect(out.bodyHtml).toContain('Read the original')
    expect(out.bodyHtml).not.toContain('Full body')
  })
  it('appends the source line when asked', () => {
    const out = buildBody(item(), { ...base, appendSourceLink: true })
    expect(out.bodyHtml).toContain('Originally published at')
    expect(out.bodyHtml).toContain('example.test')
  })
  it('cuts long excerpts at a word boundary', () => {
    const long = item({ summaryHtml: `${'word '.repeat(200)}end` })
    const out = buildBody(long, { ...base, excerptLength: 50 })
    expect(out.excerpt.length).toBeLessThanOrEqual(50)
    expect(out.excerpt.endsWith('…')).toBe(true)
  })
})

describe('publishedAtFor / slugs', () => {
  const now = new Date('2024-06-01T00:00:00Z')
  it('uses the item date, never the future, else now', () => {
    expect(publishedAtFor(item(), true, now).toISOString()).toBe('2024-01-01T00:00:00.000Z')
    expect(publishedAtFor(item({ publishedAt: new Date('2030-01-01') }), true, now)).toBe(now)
    expect(publishedAtFor(item({ publishedAt: null }), true, now)).toBe(now)
    expect(publishedAtFor(item(), false, now)).toBe(now)
  })
  it('only forces a slug when the title cannot make one', () => {
    expect(slugFor('Hello World', 'k')).toBe('')
    expect(slugFor('你好', 'k')).toBe(fallbackSlug('k'))
    expect(fallbackSlug('k')).toMatch(/^imported-[0-9a-f]{10}$/)
  })
})

describe('image candidate order', () => {
  const html = '<p><img src="/inline.png"><img src="https://cdn.test/two.png"></p>'
  it('auto: enclosure/media first, then <img> tags in order', () => {
    expect(
      imageCandidateOrder({ candidates: ['https://x.test/enc.png', 'https://x.test/thumb.png'], html, itemLink: 'https://example.test/a', mode: 'auto' }),
    ).toEqual(['https://x.test/enc.png', 'https://x.test/thumb.png', 'https://example.test/inline.png', 'https://cdn.test/two.png'])
  })
  it('enclosure mode ignores <img> tags; none returns nothing', () => {
    expect(imageCandidateOrder({ candidates: ['https://x.test/enc.png'], html, itemLink: null, mode: 'enclosure' })).toEqual(['https://x.test/enc.png'])
    expect(imageCandidateOrder({ candidates: ['https://x.test/enc.png'], html, itemLink: null, mode: 'none' })).toEqual([])
  })
  it('reads og:image and twitter:image from a page', () => {
    expect(extractOgImage('<meta property="og:image" content="/pic.jpg">', 'https://example.test/a')).toBe('https://example.test/pic.jpg')
    expect(extractOgImage('<meta name="twitter:image" content="https://t.test/x.png">', 'https://example.test/a')).toBe('https://t.test/x.png')
    expect(extractOgImage('<meta property="og:image" content="javascript:alert(1)">', 'https://example.test/a')).toBeNull()
    expect(extractOgImage('<p>nothing</p>', 'https://example.test/a')).toBeNull()
  })
})

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { menuDocHref } from '@/menus'
import { formatDate } from '@/utilities/formatDate'
import { generatePagePreviewPath } from '@/utilities/generatePreviewPath'
import {
  buildPagePath,
  isReservedPageSlug,
  pageIdOf,
  pagePathFromDoc,
  pageSlugProblem,
  pathFromSegments,
  RESERVED_PAGE_SLUGS,
} from '@/utilities/pages'

describe('page paths', () => {
  it('builds nested paths', () => {
    expect(buildPagePath(['about', 'team'])).toBe('/about/team')
    expect(buildPagePath(['about'])).toBe('/about')
    expect(buildPagePath([' about ', '', null, 'team'])).toBe('/about/team')
    expect(buildPagePath([])).toBe('/')
  })

  it('reads the path from the last breadcrumb, falling back to the slug', () => {
    expect(
      pagePathFromDoc({ slug: 'team', breadcrumbs: [{ url: '/about' }, { url: '/about/team' }] }),
    ).toBe('/about/team')
    expect(pagePathFromDoc({ slug: 'team', breadcrumbs: [] })).toBe('/team')
    expect(pagePathFromDoc({ slug: '' })).toBeNull()
    expect(pagePathFromDoc(null)).toBeNull()
  })

  it('turns URL segments into a path', () => {
    expect(pathFromSegments(['about', 'team'])).toBe('/about/team')
    expect(pathFromSegments(['caf%C3%A9'])).toBe('/café')
    expect(pathFromSegments(['%E0%A4%A'])).toBe('/%E0%A4%A')
    expect(pathFromSegments(undefined)).toBe('/')
  })

  it('extracts ids from populated or raw relations', () => {
    expect(pageIdOf('3')).toBe('3')
    expect(pageIdOf({ id: '4' })).toBe('4')
    expect(pageIdOf(null)).toBeNull()
  })

  it('links menu entries to the nested path', () => {
    expect(
      menuDocHref({ slug: 'team', breadcrumbs: [{ url: '/about' }, { url: '/about/team' }] }, 'pages'),
    ).toBe('/about/team')
  })
})

describe('reserved page slugs', () => {
  it('reserves every route the site already uses', () => {
    for (const slug of [
      'posts', 'admin', 'api', 'next', 'category', 'tag', 'author', 'search',
      'feed.xml', 'sitemap.xml', 'robots.txt',
    ]) {
      expect(RESERVED_PAGE_SLUGS).toContain(slug)
      expect(isReservedPageSlug(slug)).toBe(true)
    }
    expect(isReservedPageSlug(' Admin ')).toBe(true)
    expect(isReservedPageSlug('about')).toBe(false)
  })

  it('rejects reserved slugs at the top level only', () => {
    expect(pageSlugProblem('admin', false)).toMatch(/reserved/)
    expect(pageSlugProblem('admin', true)).toBeNull()
    expect(pageSlugProblem('about', false)).toBeNull()
    expect(pageSlugProblem('', false)).toBeNull()
  })

  it('rejects slashes and spaces', () => {
    expect(pageSlugProblem('a/b', true)).toMatch(/cannot contain/)
    expect(pageSlugProblem('a b', false)).toMatch(/cannot contain/)
  })
})

describe('generatePagePreviewPath', () => {
  const original = process.env.PREVIEW_SECRET
  beforeEach(() => {
    process.env.PREVIEW_SECRET = 's3cret'
  })
  afterEach(() => {
    if (original === undefined) delete process.env.PREVIEW_SECRET
    else process.env.PREVIEW_SECRET = original
  })

  const pathOf = (url: string) => new URL(url, 'http://x').searchParams.get('path')

  it('uses /untitled for an empty path and appends ?id= when known', () => {
    expect(pathOf(generatePagePreviewPath('', undefined))).toBe('/untitled')
    expect(pathOf(generatePagePreviewPath(null, 7))).toBe('/untitled?id=7')
    expect(pathOf(generatePagePreviewPath('/about/team'))).toBe('/about/team')
    expect(pathOf(generatePagePreviewPath('/about/team', 12))).toBe('/about/team?id=12')
  })

  it('goes through /next/preview with the secret', () => {
    const url = generatePagePreviewPath('/about')
    expect(url.startsWith('/next/preview?')).toBe(true)
    expect(new URL(url, 'http://x').searchParams.has('previewSecret')).toBe(false)
    expect(url).not.toContain('s3cret')
  })
})

describe('formatDate', () => {
  const value = '2026-12-01T23:30:00.000Z'

  it('formats long (default) in the site language', () => {
    expect(formatDate(value, { language: 'en-GB' })).toBe('1 December 2026')
    expect(formatDate(value, { dateFormat: 'long', language: 'en-US' })).toBe('December 1, 2026')
  })

  it('supports medium, short and iso', () => {
    expect(formatDate(value, { dateFormat: 'medium', language: 'en-GB' })).toBe('1 Dec 2026')
    expect(formatDate(value, { dateFormat: 'short', language: 'en-GB' })).toBe('01/12/2026')
    expect(formatDate(value, { dateFormat: 'iso' })).toBe('2026-12-01')
  })

  it('applies the timezone', () => {
    expect(formatDate(value, { dateFormat: 'iso', timezone: 'UTC' })).toBe('2026-12-01')
    expect(formatDate(value, { dateFormat: 'iso', timezone: 'Asia/Tokyo' })).toBe('2026-12-02')
  })

  it('falls back safely on a bad timezone, language or input', () => {
    expect(formatDate(value, { dateFormat: 'iso', timezone: 'Not/AZone' })).toBe('2026-12-01')
    expect(formatDate(value, { language: '%%%' })).toMatch(/2026/)
    expect(formatDate(null)).toBeNull()
    expect(formatDate('nonsense')).toBeNull()
  })
})

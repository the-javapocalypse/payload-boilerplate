import { describe, expect, it } from 'vitest'

import {
  buildPagination,
  dateArchiveLabel,
  legacyFilterRedirect,
  pageHref,
  parseDateArchive,
  parsePageNumber,
  splitPageSuffix,
} from '@/utilities/archives'
import { isReservedPageSlug } from '@/utilities/pages'
import { menuDocHref } from '@/menus'

describe('parsePageNumber', () => {
  it('accepts plain positive integers only', () => {
    expect(parsePageNumber('1')).toBe(1)
    expect(parsePageNumber('42')).toBe(42)
    for (const bad of ['0', '-1', '01', '1.5', '1e3', 'abc', '', undefined, null, '99999999']) {
      expect(parsePageNumber(bad as never)).toBeNull()
    }
    expect(parsePageNumber(['3', '4'])).toBe(3)
  })
})

describe('pageHref', () => {
  it('has no /page/1 and no double slash at the root', () => {
    expect(pageHref('/', 1)).toBe('/')
    expect(pageHref('/', 2)).toBe('/page/2')
    expect(pageHref('/category/news', 1)).toBe('/category/news')
    expect(pageHref('/category/news', 3)).toBe('/category/news/page/3')
    expect(pageHref('/blog/', 2)).toBe('/blog/page/2')
  })

  it('supports query style for search and keeps q', () => {
    const q = { q: 'kyoto trip' }
    expect(pageHref('/search', 1, { query: q, style: 'query' })).toBe('/search?q=kyoto+trip')
    expect(pageHref('/search', 2, { query: q, style: 'query' })).toBe('/search?q=kyoto+trip&page=2')
  })
})

describe('buildPagination', () => {
  const href = (n: number) => pageHref('/', n)

  it('is empty for one page', () => {
    const p = buildPagination(1, 1, href)
    expect(p.pages).toEqual([])
    expect(p.prev).toBeNull()
    expect(p.next).toBeNull()
  })

  it('links prev/next and marks the current page', () => {
    const first = buildPagination(1, 3, href)
    expect(first.prev).toBeNull()
    expect(first.next).toBe('/page/2')
    const mid = buildPagination(2, 3, href)
    expect(mid.prev).toBe('/')
    expect(mid.next).toBe('/page/3')
    expect(mid.pages.filter((i) => i.kind === 'page' && i.current)).toHaveLength(1)
    expect(buildPagination(3, 3, href).next).toBeNull()
  })

  it('windows long ranges with gaps', () => {
    const items = buildPagination(10, 20, href).pages.map((i) => (i.kind === 'gap' ? '…' : i.n))
    expect(items).toEqual([1, '…', 8, 9, 10, 11, 12, '…', 20])
    const early = buildPagination(1, 20, href).pages.map((i) => (i.kind === 'gap' ? '…' : i.n))
    expect(early).toEqual([1, 2, 3, '…', 20])
  })
})

describe('parseDateArchive', () => {
  it('parses a valid month into a UTC range', () => {
    const range = parseDateArchive('2026', '11')
    expect(range?.start.toISOString()).toBe('2026-11-01T00:00:00.000Z')
    expect(range?.end.toISOString()).toBe('2026-12-01T00:00:00.000Z')
    expect(parseDateArchive('2026', '12')?.end.toISOString()).toBe('2027-01-01T00:00:00.000Z')
    expect(dateArchiveLabel(range!)).toBe('November 2026')
  })

  it('rejects anything that is not YYYY/MM', () => {
    for (const [y, m] of [
      ['2026', '13'],
      ['2026', '00'],
      ['2026', '1'],
      ['26', '11'],
      ['0999', '11'],
      ['about', 'team'],
      ['2026', 'team'],
    ]) {
      expect(parseDateArchive(y, m)).toBeNull()
    }
  })
})

describe('legacyFilterRedirect', () => {
  it('maps old query filters to archive paths', () => {
    expect(legacyFilterRedirect({ category: 'field-notes' })).toBe('/category/field-notes')
    expect(legacyFilterRedirect({ tag: 'travel' })).toBe('/tag/travel')
    expect(legacyFilterRedirect({ category: 'a b' })).toBe('/category/a%20b')
    expect(legacyFilterRedirect({ category: ['x', 'y'] })).toBe('/category/x')
    expect(legacyFilterRedirect({ category: 'c', tag: 't' })).toBe('/category/c')
  })

  it('returns null without a usable filter', () => {
    expect(legacyFilterRedirect({})).toBeNull()
    expect(legacyFilterRedirect({ category: '  ' })).toBeNull()
  })
})

describe('splitPageSuffix', () => {
  it('detects a trailing page/<n>', () => {
    expect(splitPageSuffix(['blog', 'page', '2'])).toEqual({ page: 2, rest: ['blog'] })
    expect(splitPageSuffix(['blog', 'page', '1'])).toEqual({ page: 1, rest: ['blog'] })
    expect(splitPageSuffix(['blog', 'page', 'x'])).toBeNull()
    expect(splitPageSuffix(['page', '2'])).toEqual({ page: 2, rest: [] })
    expect(splitPageSuffix(['about'])).toBeNull()
  })
})

describe('routes and menus', () => {
  it('reserves the archive route slugs', () => {
    for (const slug of ['category', 'tag', 'author', 'search', 'page']) {
      expect(isReservedPageSlug(slug)).toBe(true)
    }
  })

  it('emits archive URLs for taxonomy menu items', () => {
    expect(menuDocHref({ slug: 'field-notes' }, 'categories')).toBe('/category/field-notes')
    expect(menuDocHref({ slug: 'travel' }, 'tags')).toBe('/tag/travel')
  })
})

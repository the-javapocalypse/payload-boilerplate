/** Pure helpers for archive URLs, pagination and date archives. No data access here. */

export type PaginationItem =
  | { current: boolean; href: string; kind: 'page'; n: number }
  | { kind: 'gap' }

export type Pagination = {
  next: string | null
  page: number
  /** Numbered links with `gap` markers; empty when there is only one page. */
  pages: PaginationItem[]
  prev: string | null
  totalPages: number
}

/** `/page/3` -> 3. Only plain positive integers count ("03", "1e3", "-1" are not page numbers). */
export function parsePageNumber(value: string | string[] | null | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (!raw || !/^[1-9]\d{0,6}$/.test(raw)) return null
  return Number(raw)
}

/**
 * URL of page `n` of a listing. Page 1 is the base itself (no `/page/1`). `query` params (such
 * as a search `q`) are kept; with `style: 'query'` the page number goes in `?page=` instead.
 */
export function pageHref(
  basePath: string,
  n: number,
  options: { query?: Record<string, string | undefined>; style?: 'path' | 'query' } = {},
): string {
  const base = basePath === '/' ? '' : basePath.replace(/\/+$/, '')
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value) params.set(key, value)
  }
  let path = base || '/'
  if (n > 1) {
    if (options.style === 'query') params.set('page', String(n))
    else path = `${base}/page/${n}`
  }
  const qs = params.toString()
  return qs ? `${path}?${qs}` : path
}

/** Previous/next links and a windowed list of numbered links (first, last, current +/- 2). */
export function buildPagination(
  page: number,
  totalPages: number,
  hrefFor: (n: number) => string,
): Pagination {
  if (totalPages <= 1) return { next: null, page, pages: [], prev: null, totalPages }

  const wanted = new Set<number>([1, totalPages])
  for (let n = page - 2; n <= page + 2; n += 1) if (n >= 1 && n <= totalPages) wanted.add(n)

  const pages: PaginationItem[] = []
  let last = 0
  for (const n of [...wanted].sort((a, b) => a - b)) {
    if (n - last > 1) pages.push({ kind: 'gap' })
    pages.push({ current: n === page, href: hrefFor(n), kind: 'page', n })
    last = n
  }

  return {
    next: page < totalPages ? hrefFor(page + 1) : null,
    page,
    pages,
    prev: page > 1 ? hrefFor(page - 1) : null,
    totalPages,
  }
}

export type DateArchive = {
  /** Inclusive start (UTC). */
  end: Date
  month: number
  start: Date
  year: number
}

/**
 * `/2026/11` -> the UTC range of that month, or null when the segments are not a date archive.
 * Year is four digits (1000-9999); month is exactly two digits, 01-12.
 */
export function parseDateArchive(year: string, month: string): DateArchive | null {
  if (!/^[1-9]\d{3}$/.test(year) || !/^(0[1-9]|1[0-2])$/.test(month)) return null
  const y = Number(year)
  const m = Number(month)
  return {
    end: new Date(Date.UTC(y, m, 1)),
    month: m,
    start: new Date(Date.UTC(y, m - 1, 1)),
    year: y,
  }
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export function dateArchiveLabel(archive: Pick<DateArchive, 'month' | 'year'>): string {
  return `${MONTHS[archive.month - 1]} ${archive.year}`
}

/** Old filter URLs (`/?category=x`, `/?tag=x`) -> the new archive path, or null when none apply. */
export function legacyFilterRedirect(query: {
  category?: string | string[]
  tag?: string | string[]
}): string | null {
  const first = (value: string | string[] | undefined) => {
    const raw = Array.isArray(value) ? value[0] : value
    return raw && raw.trim() ? raw.trim() : null
  }
  const category = first(query.category)
  if (category) return `/category/${encodeURIComponent(category)}`
  const tag = first(query.tag)
  if (tag) return `/tag/${encodeURIComponent(tag)}`
  return null
}

/**
 * If the trailing path segments are `page/<n>` (n >= 2), returns the remaining segments and n.
 * `page/1` returns n = 1 so the caller can redirect to the canonical URL.
 */
export function splitPageSuffix(segments: string[]): { page: number; rest: string[] } | null {
  if (segments.length < 2) return null
  const n = parsePageNumber(segments[segments.length - 1])
  if (n === null || segments[segments.length - 2] !== 'page') return null
  return { page: n, rest: segments.slice(0, -2) }
}

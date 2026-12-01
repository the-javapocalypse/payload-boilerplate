/** Top-level paths that are never a page document. */
const NON_DOCUMENT = new Set(['admin', 'api', 'author', 'category', 'feed.xml', 'next', 'page', 'robots.txt', 'search', 'sitemap.xml', 'tag'])

export type EditTarget = { collection: 'pages' | 'posts'; slug: string }

/** Which document a public path shows, for the admin bar "Edit" link. Null on archives, search, home and unknown paths. */
export function editTargetFor(pathname: string): EditTarget | null {
  const segments = pathname.split('/').filter(Boolean).map((segment) => decodeURIComponent(segment))
  if (segments.length === 0) return null
  if (segments[0] === 'posts') return segments.length === 2 ? { collection: 'posts', slug: segments[1] } : null
  if (NON_DOCUMENT.has(segments[0])) return null
  // `/<path>/page/<n>` pagination of a posts page: edit the page itself.
  const pageAt = segments.lastIndexOf('page')
  const path = pageAt > 0 && /^\d+$/.test(segments[pageAt + 1] ?? '') ? segments.slice(0, pageAt) : segments
  return { collection: 'pages', slug: path[path.length - 1] }
}

export function adminEditUrl(adminRoute: string, collection: string, id: number | string): string {
  return `${adminRoute}/collections/${collection}/${id}`
}

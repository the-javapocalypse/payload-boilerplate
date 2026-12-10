/** Pure helpers for the RSS feed and the sitemap. No data access here. */

export const PASSWORD_FEED_DESCRIPTION = 'This post is password protected.'

export function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** Site origin without a trailing slash, from NEXT_PUBLIC_SERVER_URL. */
export function serverUrl(env: string | undefined = process.env.NEXT_PUBLIC_SERVER_URL): string {
  return (env || 'http://localhost:3000').trim().replace(/\/+$/, '')
}

/** `/posts/x` -> `https://site/posts/x`. Already-absolute URLs pass through. */
export function absoluteUrl(base: string, path: string): string {
  if (/^https?:\/\//i.test(path)) return path
  const origin = base.replace(/\/+$/, '')
  if (!path || path === '/') return `${origin}/`
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`
}

type Visibility = 'password' | 'private' | 'public' | null | undefined

export type SeoPost = {
  categories?: Array<number | { id: number }> | null
  _status?: 'draft' | 'published' | null
  author?: number | { id: number } | null
  excerpt?: string | null
  id: number | string
  meta?: { description?: string | null } | null
  publishedAt?: string | null
  slug?: string | null
  tags?: Array<number | { id: number }> | null
  title?: string | null
  updatedAt?: string | null
  visibility?: Visibility
}

export type FeedItem = {
  categories: string[]
  description: string
  guid: string
  link: string
  pubDate: string | null
  title: string
}

/** Published and not private (password posts are listed, with their body withheld). */
export function isFeedPost(post: SeoPost): boolean {
  return post._status === 'published' && post.visibility !== 'private' && Boolean(post.slug?.trim())
}

/** Published and fully public: the only posts a search engine should be pointed at. */
export function isSitemapPost(post: SeoPost): boolean {
  return isFeedPost(post) && post.visibility !== 'password'
}

export function toRfc822(value: string | null | undefined): string | null {
  if (!value) return null
  const time = Date.parse(value)
  return Number.isFinite(time) ? new Date(time).toUTCString() : null
}

/** One RSS item. Password posts expose the title only. */
export function feedItemFrom(
  post: SeoPost,
  base: string,
  categoryNames: (post: SeoPost) => string[] = () => [],
): FeedItem | null {
  if (!isFeedPost(post)) return null
  const link = absoluteUrl(base, `/posts/${encodeURIComponent(post.slug as string)}`)
  const isProtected = post.visibility === 'password'
  const description = isProtected
    ? PASSWORD_FEED_DESCRIPTION
    : (post.excerpt?.trim() || post.meta?.description?.trim() || '')
  return {
    categories: isProtected ? [] : categoryNames(post),
    description,
    guid: link,
    link,
    pubDate: toRfc822(post.publishedAt ?? post.updatedAt),
    title: post.title?.trim() || (post.slug as string),
  }
}

export function buildRss({
  description,
  items,
  language,
  link,
  selfUrl,
  title,
}: {
  description: string
  items: FeedItem[]
  language?: string
  link: string
  selfUrl: string
  title: string
}): string {
  const lastBuild = items.find((item) => item.pubDate)?.pubDate ?? new Date().toUTCString()
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    `<title>${escapeXml(title)}</title>`,
    `<link>${escapeXml(link)}</link>`,
    `<description>${escapeXml(description)}</description>`,
    `<atom:link href="${escapeXml(selfUrl)}" rel="self" type="application/rss+xml" />`,
    ...(language ? [`<language>${escapeXml(language)}</language>`] : []),
    `<lastBuildDate>${lastBuild}</lastBuildDate>`,
  ]
  for (const item of items) {
    lines.push(
      '<item>',
      `<title>${escapeXml(item.title)}</title>`,
      `<link>${escapeXml(item.link)}</link>`,
      `<guid isPermaLink="true">${escapeXml(item.guid)}</guid>`,
      ...(item.pubDate ? [`<pubDate>${item.pubDate}</pubDate>`] : []),
      ...item.categories.map((name) => `<category>${escapeXml(name)}</category>`),
      `<description>${escapeXml(item.description)}</description>`,
      '</item>',
    )
  }
  lines.push('</channel>', '</rss>')
  return lines.join('\n')
}

export type SitemapEntry = { lastModified?: Date; url: string }

type Tax = { id: number; parent?: number | { id: number } | null; slug?: string | null }
type SeoPage = {
  _status?: 'draft' | 'published' | null
  id?: number
  breadcrumbs?: Array<{ url?: string | null } | null> | null
  slug?: string | null
  updatedAt?: string | null
}
type SeoAuthor = { id: number; slug?: string | null }

const idOf = (value: number | { id: number } | null | undefined): number | null =>
  value == null ? null : typeof value === 'object' ? value.id : value

const dateOf = (value: string | null | undefined): Date | undefined => {
  const time = value ? Date.parse(value) : NaN
  return Number.isFinite(time) ? new Date(time) : undefined
}

/**
 * Builds the sitemap. `posts` is every published, non-private post (password ones only count
 * towards archives; they get no URL of their own). Category archives include child-category
 * posts, so a parent category is listed when any descendant has posts.
 */
export function buildSitemapEntries({
  authors,
  base,
  categories,
  frontPageId = null,
  pages,
  posts,
  tags,
}: {
  authors: SeoAuthor[]
  base: string
  categories: Tax[]
  /** The static front page (Reading settings): it is served at `/`, so its own path is not listed. */
  frontPageId?: number | null
  pages: SeoPage[]
  posts: SeoPost[]
  tags: Tax[]
}): SitemapEntry[] {
  const listed = posts.filter(isFeedPost)
  const entries: SitemapEntry[] = []
  const newest = listed
    .map((post) => dateOf(post.updatedAt))
    .filter((d): d is Date => Boolean(d))
    .sort((a, b) => b.getTime() - a.getTime())[0]
  entries.push({ lastModified: newest, url: absoluteUrl(base, '/') })

  for (const post of listed.filter(isSitemapPost)) {
    entries.push({
      lastModified: dateOf(post.updatedAt),
      url: absoluteUrl(base, `/posts/${encodeURIComponent(post.slug as string)}`),
    })
  }

  for (const page of pages) {
    if (page._status !== 'published') continue
    if (frontPageId != null && page.id === frontPageId) continue
    const crumb = page.breadcrumbs?.[page.breadcrumbs.length - 1]?.url
    const path = typeof crumb === 'string' && crumb.startsWith('/') ? crumb : page.slug ? `/${page.slug}` : null
    if (!path || path === '/') continue
    entries.push({ lastModified: dateOf(page.updatedAt), url: absoluteUrl(base, path) })
  }

  const used = new Set<number>()
  const parentOf = new Map(categories.map((c) => [c.id, idOf(c.parent)]))
  for (const post of listed) {
    for (const cat of post.categories ?? []) {
      let id = idOf(cat)
      const seen = new Set<number>()
      while (id != null && !seen.has(id)) {
        seen.add(id)
        used.add(id)
        id = parentOf.get(id) ?? null
      }
    }
  }
  for (const category of categories) {
    if (category.slug && used.has(category.id)) {
      entries.push({ url: absoluteUrl(base, `/category/${encodeURIComponent(category.slug)}`) })
    }
  }

  const usedTags = new Set(listed.flatMap((post) => (post.tags ?? []).map(idOf)))
  for (const tag of tags) {
    if (tag.slug && usedTags.has(tag.id)) {
      entries.push({ url: absoluteUrl(base, `/tag/${encodeURIComponent(tag.slug)}`) })
    }
  }

  const usedAuthors = new Set(listed.map((post) => idOf(post.author)))
  for (const author of authors) {
    if (author.slug && usedAuthors.has(author.id)) {
      entries.push({ url: absoluteUrl(base, `/author/${encodeURIComponent(author.slug)}`) })
    }
  }

  return entries
}

/** robots.txt rules as the Next metadata object. */
export function robotsRules(discourage: boolean, base: string) {
  return {
    rules: discourage
      ? { userAgent: '*', disallow: '/' }
      : { userAgent: '*', allow: '/', disallow: ['/admin', '/api', '/next/', '/search'] },
    sitemap: absoluteUrl(base, '/sitemap.xml'),
  }
}

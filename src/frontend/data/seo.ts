import type { Payload } from 'payload'

import type { Category, Post, SiteSetting } from '@/payload-types'
import { siteConfig } from '@/site.config'
import { pageIdOf } from '@/utilities/pages'
import {
  buildRss,
  buildSitemapEntries,
  absoluteUrl,
  feedItemFrom,
  serverUrl,
  type SeoPost,
  type SitemapEntry,
} from '@/utilities/seo'

const PAGE_SIZE = 500

/** Every published, non-private post (drafts, private and trashed posts never come back). */
export async function loadListedPosts(payload: Payload): Promise<SeoPost[]> {
  const posts: SeoPost[] = []
  for (let page = 1; ; page += 1) {
    const result = await payload.find({
      collection: 'posts',
      depth: 0,
      limit: PAGE_SIZE,
      page,
      overrideAccess: true,
      select: {
        _status: true,
        author: true,
        categories: true,
        excerpt: true,
        publishedAt: true,
        slug: true,
        tags: true,
        title: true,
        updatedAt: true,
        visibility: true,
      },
      sort: '-publishedAt',
      where: {
        and: [{ _status: { equals: 'published' } }, { visibility: { not_equals: 'private' } }],
      },
    })
    posts.push(...(result.docs as unknown as SeoPost[]))
    if (page >= result.totalPages) break
  }
  return posts
}

export async function loadSitemap(payload: Payload): Promise<SitemapEntry[]> {
  const base = serverUrl()
  const [posts, pages, categories, tags, authors, settings] = await Promise.all([
    loadListedPosts(payload),
    payload.find({
      collection: 'pages',
      depth: 0,
      limit: 0,
      overrideAccess: true,
      pagination: false,
      select: { _status: true, breadcrumbs: true, id: true, slug: true, updatedAt: true },
      where: { _status: { equals: 'published' } },
    }),
    payload.find({ collection: 'categories', depth: 0, limit: 0, pagination: false }),
    payload.find({ collection: 'tags', depth: 0, limit: 0, pagination: false }),
    payload.find({ collection: 'users', depth: 0, limit: 0, pagination: false, select: { slug: true } }),
    payload.findGlobal({ depth: 0, slug: 'site-settings' }),
  ])
  return buildSitemapEntries({
    authors: authors.docs,
    base,
    categories: categories.docs as Category[],
    frontPageId: settings.homepageDisplays === 'staticPage' ? (pageIdOf(settings.homepage) as string | null) : null,
    pages: pages.docs,
    posts,
    tags: tags.docs,
  })
}

/** Posts per feed: the Reading setting, else 20. */
export function feedLimit(settings: Pick<SiteSetting, 'postsPerPage'>): number {
  const value = Number(settings.postsPerPage)
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : 20
}

/** RSS 2.0 of the latest posts, optionally for one category (including its sub-categories). */
export async function buildFeed(
  payload: Payload,
  options: { category?: { ids: string[]; name: string; slug: string } } = {},
): Promise<string> {
  const base = serverUrl()
  const settings = await payload.findGlobal({ depth: 0, slug: 'site-settings' })
  const siteTitle = settings.siteTitle?.trim() || siteConfig.name
  const tagline = settings.tagline?.trim() || siteConfig.tagline

  const found = await payload.find({
    collection: 'posts',
    depth: 1,
    limit: feedLimit(settings),
    overrideAccess: true,
    sort: '-publishedAt',
    where: {
      and: [
        { _status: { equals: 'published' } },
        { visibility: { not_equals: 'private' } },
        ...(options.category ? [{ categories: { in: options.category.ids } }] : []),
      ],
    },
  })

  const names = (post: SeoPost) =>
    ((post as unknown as Post).categories ?? []).flatMap((category) =>
      typeof category === 'object' && category.name ? [category.name] : [],
    )
  const items = found.docs.flatMap((post) => {
    const item = feedItemFrom(post as unknown as SeoPost, base, names)
    return item ? [item] : []
  })

  const path = options.category ? `/category/${encodeURIComponent(options.category.slug)}` : '/'
  return buildRss({
    description: tagline,
    items,
    language: settings.language || siteConfig.locale,
    link: absoluteUrl(base, path),
    selfUrl: absoluteUrl(base, `${options.category ? path : ''}/feed.xml`),
    title: options.category ? `${options.category.name} - ${siteTitle}` : siteTitle,
  })
}

export const FEED_HEADERS = {
  'Cache-Control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600',
  'Content-Type': 'application/rss+xml; charset=utf-8',
}

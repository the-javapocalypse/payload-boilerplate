import type { Payload, Where } from 'payload'

import type { PostsPage } from '@/frontend/data/posts'
import { queryPosts } from '@/frontend/data/posts'
import type { Category, Page, Post, Tag, User } from '@/payload-types'
import { mediaImage, type ResolvedImage } from '@/utilities/mediaSize'
import { pagePathFromDoc } from '@/utilities/pages'

type Viewer = { id: number | string } | null | undefined

/** A category plus the ids of itself and every descendant (WordPress lists child-category posts too). */
export async function findCategoryTree(
  payload: Payload,
  slug: string,
): Promise<{ category: Category; ids: number[] } | null> {
  const category = (
    await payload.find({
      collection: 'categories',
      depth: 0,
      limit: 1,
      pagination: false,
      where: { slug: { equals: slug } },
    })
  ).docs[0]
  if (!category) return null

  const ids = new Set<number>([category.id])
  let frontier = [category.id]
  while (frontier.length) {
    const children = await payload.find({
      collection: 'categories',
      depth: 0,
      limit: 0,
      pagination: false,
      where: { parent: { in: frontier } },
    })
    frontier = []
    for (const child of children.docs) {
      if (!ids.has(child.id)) {
        ids.add(child.id)
        frontier.push(child.id)
      }
    }
  }
  return { category, ids: [...ids] }
}

export async function findTag(payload: Payload, slug: string): Promise<Tag | null> {
  const found = await payload.find({
    collection: 'tags',
    depth: 0,
    limit: 1,
    where: { slug: { equals: slug } },
  })
  return found.docs[0] ?? null
}

/** Only the public fields of a user. Email, role and the rest never leave this function. */
export type PublicAuthor = {
  avatar: ResolvedImage | null
  bio: string | null
  id: number
  name: string
  slug: string
}

export async function findAuthor(payload: Payload, slug: string): Promise<PublicAuthor | null> {
  const user = (
    await payload.find({
      collection: 'users',
      depth: 1,
      limit: 1,
      where: { slug: { equals: slug } },
    })
  ).docs[0] as User | undefined
  if (!user?.slug) return null
  return {
    avatar: mediaImage(user.avatar, 'thumbnail'),
    bio: user.bio?.trim() || null,
    id: user.id,
    name: user.displayName?.trim() || user.slug,
    slug: user.slug,
  }
}

export const taxonomyWhere = {
  author: (id: number): Where => ({ author: { equals: id } }),
  category: (ids: number[]): Where => ({ categories: { in: ids } }),
  date: (start: Date, end: Date): Where => ({
    and: [
      { publishedAt: { greater_than_equal: start.toISOString() } },
      { publishedAt: { less_than: end.toISOString() } },
    ],
  }),
  tag: (id: number): Where => ({ tags: { equals: id } }),
}

/** Whitespace-separated terms, at most 6, each at least one character. */
export function searchTerms(query: string): string[] {
  return query.trim().split(/\s+/).filter(Boolean).slice(0, 6)
}

export type SearchResult = {
  /** ISO publish date (posts) or last update (pages). */
  date: string | null
  excerpt: string | null
  href: string
  id: string
  /** Password-protected post: show "Protected: ..." and no excerpt. */
  protected: boolean
  title: string
  type: 'page' | 'post'
}

export type SearchPage = {
  page: number
  results: SearchResult[]
  totalDocs: number
  totalPages: number
}

const MAX_SEARCH_WINDOW = 500

/**
 * Searches published posts and pages by title and excerpt (pages: SEO description). Every term
 * must match somewhere (AND), case-insensitively. Body text is not searched. Both collections are
 * queried newest-first up to the requested window and merged, so deep pages cost more.
 */
export async function searchContent({
  limit,
  page = 1,
  payload,
  query,
  user,
}: {
  limit: number
  page?: number
  payload: Payload
  query: string
  user?: Viewer
}): Promise<SearchPage> {
  const terms = searchTerms(query)
  if (!terms.length) return { page, results: [], totalDocs: 0, totalPages: 0 }

  const window = Math.min(page * limit, MAX_SEARCH_WINDOW)
  const termWhere = (fields: string[]): Where => ({
    and: terms.map((term) => ({ or: fields.map((field) => ({ [field]: { like: term } })) })),
  })

  const [posts, pages]: [PostsPage, { docs: Page[]; totalDocs: number }] = await Promise.all([
    queryPosts({ limit: window, payload, user, where: termWhere(['title', 'excerpt']) }),
    payload.find({
      collection: 'pages',
      depth: 0,
      limit: window,
      sort: '-updatedAt',
      where: {
        and: [{ _status: { equals: 'published' } }, termWhere(['title', 'meta.description'])],
      },
    }),
  ])

  const merged: SearchResult[] = [
    ...posts.docs.map((post: Post): SearchResult => {
      const isProtected = post.visibility === 'password'
      return {
        date: post.publishedAt ?? null,
        excerpt: isProtected ? null : post.excerpt || null,
        href: `/posts/${post.slug}`,
        id: `post-${post.id}`,
        protected: isProtected,
        title: post.title,
        type: 'post',
      }
    }),
    ...pages.docs.flatMap((doc): SearchResult[] => {
      const href = pagePathFromDoc(doc)
      if (!href) return []
      return [
        {
          date: doc.updatedAt,
          excerpt: doc.meta?.description || null,
          href,
          id: `page-${doc.id}`,
          protected: false,
          title: doc.title,
          type: 'page',
        },
      ]
    }),
  ].sort((a, b) => Date.parse(b.date ?? '') - Date.parse(a.date ?? '') || 0)

  const totalDocs = posts.totalDocs + pages.totalDocs
  return {
    page,
    results: merged.slice((page - 1) * limit, page * limit),
    totalDocs,
    totalPages: Math.ceil(totalDocs / limit),
  }
}

import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'
import type { Payload, Where } from 'payload'

import { getCurrentUser } from '@/frontend/data/currentUser'
import type { Post, SiteSetting } from '@/payload-types'
import { mediaImage, type ResolvedImage } from '@/utilities/mediaSize'
import { stickyFirst } from '@/utilities/stickySort'

export const DEFAULT_POSTS_PER_PAGE = 10

export function postsPerPage(settings: Pick<SiteSetting, 'postsPerPage'>): number {
  const value = Number(settings.postsPerPage)
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : DEFAULT_POSTS_PER_PAGE
}

type Viewer = { id: number | string } | null | undefined

/** The logged-in Payload user of this request (any role), or null. Resolved once per request. */
export const getViewer = getCurrentUser

/** True when the request carries a valid Payload login (any role). */
export async function isLoggedIn(): Promise<boolean> {
  return Boolean(await getViewer())
}

export type PostsPage = {
  docs: Post[]
  page: number
  totalDocs: number
  totalPages: number
}

/**
 * The one place that lists posts for visitors: published only, trashed excluded (Payload default),
 * private posts hidden unless a `user` is logged in, password posts included (templates label
 * them "Protected: ..."). `where` adds filters (category, author, date range, search).
 */
export async function queryPosts({
  limit = DEFAULT_POSTS_PER_PAGE,
  page = 1,
  payload,
  sort = '-publishedAt',
  user,
  where,
}: {
  limit?: number
  page?: number
  payload: Payload
  sort?: string | string[]
  user?: Viewer
  where?: Where
}): Promise<PostsPage> {
  const found = await payload.find({
    collection: 'posts',
    depth: 1,
    limit,
    page,
    sort,
    where: {
      and: [
        { _status: { equals: 'published' } },
        ...(user ? [] : [{ visibility: { not_equals: 'private' as const } }]),
        ...(where ? [where] : []),
      ],
    },
  })

  return {
    docs: found.docs,
    page: found.page ?? page,
    totalDocs: found.totalDocs,
    totalPages: found.totalPages,
  }
}

/** The main blog index: sticky posts first (they fill the start of page 1), then newest first. */
export async function loadPostsIndex({
  page = 1,
  payload,
  settings,
}: {
  page?: number
  payload: Payload
  settings: SiteSetting
}): Promise<PostsPage> {
  const result = await queryPosts({
    limit: postsPerPage(settings),
    page,
    payload,
    sort: ['-sticky', '-publishedAt'],
    user: await getViewer(),
  })
  return { ...result, docs: stickyFirst(result.docs) }
}

export const LATEST_POSTS_DEFAULT = 4
export const LATEST_POSTS_MAX = 12

/** Clamps a "Latest posts" block's count to 1..12 (default 4). */
export function latestPostsLimit(value: unknown): number {
  const n = Number(value)
  if (value === null || value === undefined || value === '' || !Number.isFinite(n)) return LATEST_POSTS_DEFAULT
  return Math.min(LATEST_POSTS_MAX, Math.max(1, Math.floor(n)))
}

/**
 * The newest posts for a "Latest posts" block: same visibility rules as every list (published,
 * not trashed, private only for a logged-in viewer), newest first, optionally from one category.
 */
export async function loadLatestPosts({
  category,
  limit,
  payload,
}: {
  category?: string | { id: string } | null
  limit?: number | null
  payload: Payload
}): Promise<Post[]> {
  const categoryId = category == null ? null : typeof category === 'object' ? category.id : category
  const result = await queryPosts({
    limit: latestPostsLimit(limit),
    payload,
    user: await getViewer(),
    where: categoryId == null ? undefined : { categories: { in: [categoryId] } },
  })
  return result.docs
}

export function readingTime(post: Post): string | null {
  const parts: string[] = []
  const layout = post.layout ?? []

  if (layout.length) {
    for (const block of layout) {
      if (block.blockType === 'text' && block.content) {
        parts.push(convertLexicalToPlaintext({ data: block.content }))
      }
    }
  } else if (post.content) {
    parts.push(convertLexicalToPlaintext({ data: post.content }))
  }

  const words = parts.join(' ').trim().split(/\s+/).filter(Boolean).length
  if (!words) return null

  return `${Math.max(1, Math.round(words / 200))} min`
}

async function findPost(
  slug: string,
  payload: Payload,
  isDraft: boolean,
  canSeePrivate: boolean,
): Promise<Post | undefined> {
  const posts = await payload.find({
    collection: 'posts',
    depth: 1,
    draft: isDraft,
    limit: 1,
    where: isDraft
      ? {
          slug: {
            equals: slug,
          },
        }
      : {
          and: [
            {
              slug: {
                equals: slug,
              },
            },
            {
              _status: {
                equals: 'published',
              },
            },
            ...(canSeePrivate ? [] : [{ visibility: { not_equals: 'private' as const } }]),
          ],
        },
  })

  return posts.docs[0]
}

async function findDraftById(id: string, payload: Payload): Promise<Post | undefined> {
  const posts = await payload.find({
    collection: 'posts',
    depth: 1,
    draft: true,
    limit: 1,
    where: {
      id: {
        equals: id,
      },
    },
  })

  return posts.docs[0]
}

/** By slug; in draft mode, falls back to the `?id=` of an unsaved draft. */
export async function resolvePost(
  slug: string,
  id: string | null,
  payload: Payload,
  isDraft: boolean,
  canSeePrivate: boolean,
): Promise<Post | undefined> {
  const bySlug = await findPost(slug, payload, isDraft, canSeePrivate)
  if (bySlug || !isDraft || !id) return bySlug
  return findDraftById(id, payload)
}

/** `image` is the neighbour's cover (medium size) when it has one. */
export type PostLink = { href: string; image?: ResolvedImage | null; title: string }
export type AdjacentPosts = { next: PostLink | null; previous: PostLink | null }

const NO_ADJACENT: AdjacentPosts = { next: null, previous: null }

/**
 * WordPress-style neighbours of a post: `previous` is the next-older published post, `next` the
 * next-newer. Ordered by `publishedAt` then `id` (tiebreak). Same visibility rules as lists:
 * published only, trashed excluded by Payload, private posts only when `canSeePrivate` (logged in), future
 * dated posts excluded. Password posts are returned as "Protected: <title>" (as in lists). Two
 * indexed queries, `limit: 1`, `depth: 1` (cover only), five selected fields. Returns no neighbours when the
 * post has no `publishedAt` (unsaved draft previews).
 */
export async function loadAdjacentPosts({
  now = new Date(),
  payload,
  post,
  canSeePrivate = false,
}: {
  canSeePrivate?: boolean
  now?: Date
  payload: Payload
  post: Pick<Post, 'id' | 'publishedAt'> | null | undefined
}): Promise<AdjacentPosts> {
  if (!post || !post.publishedAt) return NO_ADJACENT

  const at = post.publishedAt
  const base: Where[] = [
    { _status: { equals: 'published' } },
    { id: { not_equals: post.id } },
    { publishedAt: { less_than_equal: now.toISOString() } },
    ...(canSeePrivate ? [] : [{ visibility: { not_equals: 'private' as const } }]),
  ]

  const find = async (direction: 'next' | 'previous') => {
    const older = direction === 'previous'
    const found = await payload.find({
      collection: 'posts',
      depth: 1,
      limit: 1,
      pagination: false,
      // Only the cover's image fields are populated, not the whole media document.
      populate: { media: { alt: true, filename: true, height: true, sizes: true, updatedAt: true, url: true, width: true } },
      select: { hero: true, publishedAt: true, slug: true, title: true, visibility: true },
      sort: older ? ['-publishedAt', '-id'] : ['publishedAt', 'id'],
      where: {
        and: [
          ...base,
          {
            or: [
              { publishedAt: older ? { less_than: at } : { greater_than: at } },
              {
                and: [
                  { publishedAt: { equals: at } },
                  { id: older ? { less_than: post.id } : { greater_than: post.id } },
                ],
              },
            ],
          },
        ],
      },
    })
    const doc = found.docs[0]
    if (!doc?.slug) return null
    return {
      href: `/posts/${doc.slug}`,
      image: mediaImage(doc.hero, 'medium'),
      title: doc.visibility === 'password' ? `Protected: ${doc.title}` : doc.title,
    }
  }

  const [previous, next] = await Promise.all([find('previous'), find('next')])
  return { next, previous }
}

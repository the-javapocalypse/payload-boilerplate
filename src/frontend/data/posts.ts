import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'
import { headers } from 'next/headers'
import type { Payload, Where } from 'payload'

import type { Post, SiteSetting } from '@/payload-types'
import { stickyFirst } from '@/utilities/stickySort'

export const DEFAULT_POSTS_PER_PAGE = 10

export function postsPerPage(settings: Pick<SiteSetting, 'postsPerPage'>): number {
  const value = Number(settings.postsPerPage)
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : DEFAULT_POSTS_PER_PAGE
}

type Viewer = { id: number | string } | null | undefined

/** The logged-in Payload user of this request (any role), or null. */
export async function getViewer(payload: Payload): Promise<Viewer> {
  const { user } = await payload.auth({ headers: await headers() })
  return user ?? null
}

/** True when the request carries a valid Payload login (any role). */
export async function isLoggedIn(payload: Payload): Promise<boolean> {
  return Boolean(await getViewer(payload))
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
    user: await getViewer(payload),
  })
  return { ...result, docs: stickyFirst(result.docs) }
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
        equals: Number(id),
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

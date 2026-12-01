import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'
import { headers } from 'next/headers'
import type { Payload } from 'payload'

import type { Post, SiteSetting } from '@/payload-types'
import { stickyFirst } from '@/utilities/stickySort'

export const DEFAULT_POSTS_PER_PAGE = 10

export function postsPerPage(settings: Pick<SiteSetting, 'postsPerPage'>): number {
  const value = Number(settings.postsPerPage)
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : DEFAULT_POSTS_PER_PAGE
}

/** True when the request carries a valid Payload login (any role). */
export async function isLoggedIn(payload: Payload): Promise<boolean> {
  const { user } = await payload.auth({ headers: await headers() })
  return Boolean(user)
}

/** The latest posts, with the optional `?category=` / `?tag=` filters, sticky first. */
export async function loadPostsIndex({
  categorySlug,
  payload,
  settings,
  tagSlug,
}: {
  categorySlug?: string
  payload: Payload
  settings: SiteSetting
  tagSlug?: string
}): Promise<Post[]> {
  const matchedCategory = categorySlug
    ? (
        await payload.find({
          collection: 'categories',
          limit: 1,
          where: { slug: { equals: categorySlug } },
        })
      ).docs[0]
    : null
  const matchedTag = tagSlug
    ? (
        await payload.find({
          collection: 'tags',
          limit: 1,
          where: { slug: { equals: tagSlug } },
        })
      ).docs[0]
    : null
  const loggedIn = await isLoggedIn(payload)
  const found = await payload.find({
    collection: 'posts',
    depth: 1,
    limit: postsPerPage(settings),
    sort: ['-sticky', '-publishedAt'],
    where: {
      and: [
        { _status: { equals: 'published' } },
        ...(loggedIn ? [] : [{ visibility: { not_equals: 'private' as const } }]),
        ...(matchedCategory ? [{ categories: { equals: matchedCategory.id } }] : []),
        ...(matchedTag ? [{ tags: { equals: matchedTag.id } }] : []),
      ],
    },
  })

  return stickyFirst(found.docs)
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

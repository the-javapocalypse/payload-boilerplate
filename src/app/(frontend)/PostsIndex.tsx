import Link from 'next/link'
import type { Payload } from 'payload'
import React from 'react'

import type { SiteSetting } from '@/payload-types'
import { formatDate } from '@/utilities/formatDate'
import { termNames } from '@/utilities/taxonomy'

import { RefreshRouteOnSave } from './posts/RefreshRouteOnSave'

export const DEFAULT_POSTS_PER_PAGE = 10

export function postsPerPage(settings: Pick<SiteSetting, 'postsPerPage'>): number {
  const value = Number(settings.postsPerPage)
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : DEFAULT_POSTS_PER_PAGE
}

/** The list of latest posts, with the optional `?category=` / `?tag=` filters. */
export async function PostsIndex({
  categorySlug,
  heading,
  isDraft,
  payload,
  settings,
  tagSlug,
}: {
  categorySlug?: string
  heading: { href: string; text: string }
  isDraft: boolean
  payload: Payload
  settings: SiteSetting
  tagSlug?: string
}) {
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
  const posts = await payload.find({
    collection: 'posts',
    depth: 1,
    limit: postsPerPage(settings),
    sort: '-publishedAt',
    where: {
      and: [
        { _status: { equals: 'published' } },
        ...(matchedCategory ? [{ categories: { equals: matchedCategory.id } }] : []),
        ...(matchedTag ? [{ tags: { equals: matchedTag.id } }] : []),
      ],
    },
  })

  return (
    <div className="index">
      {isDraft ? <RefreshRouteOnSave /> : null}
      <h1 className="index-title">
        <Link href={heading.href}>{heading.text}</Link>
      </h1>
      <section className="index-list">
        {posts.docs.map((post) => {
          const date = formatDate(post.publishedAt, settings)
          const category = termNames(post.categories)

          return (
            <a className="index-item" href={`/posts/${post.slug}`} key={post.id}>
              <h2>{post.title}</h2>
              <p className="index-byline">
                {date ? <time dateTime={post.publishedAt ?? undefined}>{date}</time> : null}
                {date && category ? <span aria-hidden="true"> · </span> : null}
                {category ? <span className="kicker">{category}</span> : null}
              </p>
              {post.excerpt ? <p>{post.excerpt}</p> : null}
            </a>
          )
        })}
      </section>
    </div>
  )
}

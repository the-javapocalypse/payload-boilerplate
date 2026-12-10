import React from 'react'

import type { Post } from '@/payload-types'
import { formatDate } from '@/utilities/formatDate'
import { termNames } from '@/utilities/taxonomy'

import type { HomeTemplateProps } from '../contract'

/** The `.index-list` of posts shared by the blog index and the archives. */
export function PostList({
  empty = 'No posts yet.',
  posts,
  settings,
}: {
  empty?: string
  posts: Post[]
  settings: HomeTemplateProps['settings']
}) {
  if (!posts.length) return <p className="dek archive-empty">{empty}</p>

  return (
    <section className="index-list">
      {posts.map((post) => {
        const date = formatDate(post.publishedAt, settings)
        const category = termNames(post.categories)
        const protectedPost = post.visibility === 'password'

        return (
          <a className="index-item" data-card href={`/posts/${post.slug}`} key={post.id}>
            <h2>{protectedPost ? `Protected: ${post.title}` : post.title}</h2>
            <p className="index-byline">
              {date ? <time dateTime={post.publishedAt ?? undefined}>{date}</time> : null}
              {date && category ? <span aria-hidden="true"> · </span> : null}
              {category ? <span className="kicker">{category}</span> : null}
            </p>
            {post.excerpt && !protectedPost ? <p>{post.excerpt}</p> : null}
          </a>
        )
      })}
    </section>
  )
}

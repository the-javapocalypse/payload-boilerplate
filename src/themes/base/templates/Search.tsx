import React from 'react'

import { formatDate } from '@/utilities/formatDate'

import type { SearchTemplateProps } from '../../contract'

/** Search results. The search route itself arrives in Phase 3; this template is ready for it. */
export function Search({ posts, query, settings }: SearchTemplateProps) {
  return (
    <div className="index">
      <h1 className="index-title">Search results for “{query}”</h1>
      <section className="index-list">
        {posts.length ? (
          posts.map((post) => {
            const date = formatDate(post.publishedAt, settings)
            return (
              <a className="index-item" href={`/posts/${post.slug}`} key={post.id}>
                <h2>{post.title}</h2>
                {date ? (
                  <p className="index-byline">
                    <time dateTime={post.publishedAt ?? undefined}>{date}</time>
                  </p>
                ) : null}
                {post.excerpt ? <p>{post.excerpt}</p> : null}
              </a>
            )
          })
        ) : (
          <p className="dek">Nothing matched your search.</p>
        )}
      </section>
    </div>
  )
}

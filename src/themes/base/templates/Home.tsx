import Link from 'next/link'
import React from 'react'

import { formatDate } from '@/utilities/formatDate'
import { termNames } from '@/utilities/taxonomy'

import type { HomeTemplateProps } from '../../contract'

/** The list of latest posts. The visually hidden `h1.index-title` is the page heading. */
export function Home({ heading, posts, settings }: HomeTemplateProps) {
  return (
    <div className="index">
      <h1 className="index-title">
        <Link href={heading.href}>{heading.text}</Link>
      </h1>
      <section className="index-list">
        {posts.map((post) => {
          const date = formatDate(post.publishedAt, settings)
          const category = termNames(post.categories)
          const protectedPost = post.visibility === 'password'

          return (
            <a className="index-item" href={`/posts/${post.slug}`} key={post.id}>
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
    </div>
  )
}

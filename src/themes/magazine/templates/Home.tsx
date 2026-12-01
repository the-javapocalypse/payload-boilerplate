import Link from 'next/link'
import React from 'react'

import { formatDate } from '@/utilities/formatDate'
import { mediaImage } from '@/utilities/mediaSize'
import { termNames } from '@/utilities/taxonomy'
import type { Post } from '@/payload-types'

import type { HomeTemplateProps } from '../../contract'

type Settings = HomeTemplateProps['settings']

function Byline({ post, settings }: { post: Post; settings: Settings }) {
  const date = formatDate(post.publishedAt, settings)
  return (
    <p className="mag-byline">
      {date ? <time dateTime={post.publishedAt ?? undefined}>{date}</time> : null}
    </p>
  )
}

function Card({ post, settings, lead = false }: { lead?: boolean; post: Post; settings: Settings }) {
  const category = termNames(post.categories)
  const locked = post.visibility === 'password'
  const image = mediaImage(post.hero, lead ? 'large' : 'medium')

  return (
    <a className={lead ? 'mag-card mag-card--lead' : 'mag-card'} href={`/posts/${post.slug}`}>
      <div className="mag-card-media">
        {image ? (
          <img
            alt={image.alt}
            height={image.height}
            loading={lead ? 'eager' : 'lazy'}
            src={image.url}
            width={image.width}
          />
        ) : (
          <span aria-hidden="true" className="mag-card-placeholder" />
        )}
      </div>
      <div className="mag-card-body">
        {category ? <p className="mag-kicker">{category}</p> : null}
        <h2>{locked ? `Protected: ${post.title}` : post.title}</h2>
        {post.excerpt && !locked ? <p className="mag-excerpt">{post.excerpt}</p> : null}
        <Byline post={post} settings={settings} />
      </div>
    </a>
  )
}

/** Lead story (the first post, sticky ones come first) over a grid of cards. */
export function Home({ heading, posts, settings }: HomeTemplateProps) {
  const [lead, ...rest] = posts

  return (
    <div className="index mag-home">
      <h1 className="index-title">
        <Link href={heading.href}>{heading.text}</Link>
      </h1>
      {lead ? <Card lead post={lead} settings={settings} /> : null}
      {rest.length ? (
        <section aria-label="More stories" className="mag-grid">
          {rest.map((post) => (
            <Card key={post.id} post={post} settings={settings} />
          ))}
        </section>
      ) : null}
    </div>
  )
}

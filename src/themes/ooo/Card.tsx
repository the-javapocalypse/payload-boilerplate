import React from 'react'

import type { Post } from '@/payload-types'
import { formatDate } from '@/utilities/formatDate'
import { mediaImage, mediaSrcSet } from '@/utilities/mediaSize'

import type { HomeTemplateProps } from '../contract'
import { postHref, postTitle, primaryCategory } from '../base/postParts'
import { ArrowIcon } from './icons'

type Heading = 'h2' | 'h3'

/**
 * A story tile: a 4:5 photograph, a small-caps category label, a serif title and an arrow. Used by
 * the "Latest posts" block, the journal and the archives. `index` staggers the scroll reveal.
 */
export function Tile({
  excerpt = false,
  index = 0,
  level = 'h3',
  post,
  sizes = '(max-width: 781px) 92vw, (max-width: 1100px) 46vw, 24vw',
}: {
  excerpt?: boolean
  index?: number
  level?: Heading
  post: Post
  sizes?: string
}) {
  const image = mediaImage(post.hero, 'medium')
  const srcSet = mediaSrcSet(post.hero)
  const label = primaryCategory(post)
  const Title = level
  const locked = post.visibility === 'password'

  return (
    <a
      className="ooo-tile"
      data-card=""
      href={postHref(post)}
      style={{ '--i': index } as React.CSSProperties}
    >
      <span className="ooo-tile-media">
        {image ? (
          <img
            alt={image.alt}
            data-img=""
            decoding="async"
            height={image.height}
            loading="lazy"
            sizes={sizes}
            src={image.url}
            srcSet={srcSet ?? undefined}
            width={image.width}
          />
        ) : (
          <span aria-hidden="true" className="ooo-placeholder" />
        )}
      </span>
      <span className="ooo-tile-text">
        {label ? <span className="ooo-eyebrow">{label}</span> : null}
        <Title className="ooo-tile-title">{postTitle(post)}</Title>
        {excerpt && post.excerpt && !locked ? <span className="ooo-tile-excerpt">{post.excerpt}</span> : null}
      </span>
      <span aria-hidden="true" className="ooo-tile-arrow">
        <ArrowIcon />
      </span>
    </a>
  )
}

/** The journal's lead story: a wide photograph beside the title, standfirst and date. */
export function LeadStory({ post, settings }: { post: Post; settings: HomeTemplateProps['settings'] }) {
  const image = mediaImage(post.hero, 'large')
  const srcSet = mediaSrcSet(post.hero)
  const label = primaryCategory(post)
  const date = formatDate(post.publishedAt, settings)
  const locked = post.visibility === 'password'

  return (
    <a className="ooo-lead" data-card="" href={postHref(post)}>
      <span className="ooo-lead-media">
        {image ? (
          <img
            alt={image.alt}
            data-img=""
            decoding="async"
            fetchPriority="high"
            height={image.height}
            sizes="(max-width: 900px) 100vw, 58vw"
            src={image.url}
            srcSet={srcSet ?? undefined}
            width={image.width}
          />
        ) : (
          <span aria-hidden="true" className="ooo-placeholder" />
        )}
      </span>
      <span className="ooo-lead-text">
        {label ? <span className="ooo-eyebrow">{label}</span> : null}
        <h2 className="ooo-lead-title">{postTitle(post)}</h2>
        {post.excerpt && !locked ? <span className="ooo-lead-excerpt">{post.excerpt}</span> : null}
        <span className="ooo-lead-meta">
          {date ? <time dateTime={post.publishedAt ?? undefined}>{date}</time> : null}
          <span className="ooo-link-arrow">
            Read the story <ArrowIcon />
          </span>
        </span>
      </span>
    </a>
  )
}

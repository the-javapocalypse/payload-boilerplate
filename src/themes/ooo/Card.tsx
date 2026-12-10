import React from 'react'

import type { Post } from '@/payload-types'
import { mediaImage } from '@/utilities/mediaSize'

function titleOf(post: Post) {
  return post.visibility === 'password' ? `Protected: ${post.title}` : post.title
}

function hrefOf(post: Post) {
  return `/posts/${post.slug}`
}

/** Full-bleed lead photograph. The title stays off the image; "Read" sits in the corner. */
export function Lead({ post }: { post: Post }) {
  const image = mediaImage(post.hero, 'large')
  const title = titleOf(post)

  return (
    <a aria-label={`Read ${title}`} className="ooo-hero" href={hrefOf(post)}>
      {image ? (
        <img alt="" data-img height={image.height} src={image.url} width={image.width} />
      ) : (
        <span aria-hidden="true" className="ooo-hero-placeholder" />
      )}
      <span className="ooo-hero-read">Read</span>
    </a>
  )
}

/** Portrait frame in the cover filmstrip. The title is the accessible name, not a caption. */
export function StripCard({ post }: { post: Post }) {
  const image = mediaImage(post.hero, 'medium')
  const title = titleOf(post)

  return (
    <a aria-label={title} className="ooo-strip-item" href={hrefOf(post)}>
      {image ? (
        <img alt="" data-img height={image.height} src={image.url} width={image.width} />
      ) : (
        <span aria-hidden="true" className="ooo-card-placeholder" />
      )}
    </a>
  )
}

/** Short story card: a 190px photograph, an uppercase label, and a light caption. */
export function Card({ post }: { post: Post }) {
  const image = mediaImage(post.hero, 'medium')
  const locked = post.visibility === 'password'
  const title = titleOf(post)

  return (
    <a className="ooo-card" data-card href={hrefOf(post)}>
      <div className="ooo-card-media">
        {image ? (
          <img alt={image.alt} data-img height={image.height} loading="lazy" src={image.url} width={image.width} />
        ) : (
          <span aria-hidden="true" className="ooo-card-placeholder" />
        )}
      </div>
      <h2>{title}</h2>
      {post.excerpt && !locked ? <p className="ooo-excerpt">{post.excerpt}</p> : null}
    </a>
  )
}

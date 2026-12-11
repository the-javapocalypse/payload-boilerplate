import React from 'react'

import type { PostLink, SingleTemplateProps } from '../contract'

/** The neighbour's cover, when it has one. `data-img` lets Customize > Image style apply. */
function Cover({ link }: { link: PostLink }) {
  if (!link.image) return null
  return (
    <span className="post-navigation-media">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" data-img decoding="async" height={link.image.height} loading="lazy" src={link.image.url} width={link.image.width} />
    </span>
  )
}

/**
 * Previous / next post links under an article (WordPress: previous = next-older, next = next-newer).
 * Renders nothing when neither exists; an empty slot is omitted. Titles are truncated by CSS only.
 */
export function PostNavigation({ adjacent }: { adjacent?: SingleTemplateProps['adjacent'] }) {
  if (!adjacent || (!adjacent.previous && !adjacent.next)) return null

  return (
    <nav aria-label="Post navigation" className="post-navigation">
      {adjacent.previous ? (
        <a
          className="post-navigation-link post-navigation-prev"
          data-link
          href={adjacent.previous.href}
          rel="prev"
        >
          <Cover link={adjacent.previous} />
          <span className="post-navigation-label">Previous post</span>
          <span className="post-navigation-title">{adjacent.previous.title}</span>
        </a>
      ) : null}
      {adjacent.next ? (
        <a
          className="post-navigation-link post-navigation-next"
          data-link
          href={adjacent.next.href}
          rel="next"
        >
          <Cover link={adjacent.next} />
          <span className="post-navigation-label">Next post</span>
          <span className="post-navigation-title">{adjacent.next.title}</span>
        </a>
      ) : null}
    </nav>
  )
}

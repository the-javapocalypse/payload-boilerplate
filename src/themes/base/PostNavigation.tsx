import React from 'react'

import type { SingleTemplateProps } from '../contract'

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
          <span className="post-navigation-label">Next post</span>
          <span className="post-navigation-title">{adjacent.next.title}</span>
        </a>
      ) : null}
    </nav>
  )
}

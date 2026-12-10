import Link from 'next/link'
import React from 'react'

import type { HomeTemplateProps } from '../../contract'
import { Pagination } from '../../base/Pagination'
import { LeadStory, Tile } from '../Card'

/**
 * The journal (posts list): a display heading, the newest story as a wide lead, then a grid of
 * tiles. On the blog index (`/`) the `h1` stays the visually hidden site title (`h1.index-title`);
 * on the Reading "posts page" the page title is the visible `h1`.
 */
export function Home({ heading, pagination, posts, settings }: HomeTemplateProps) {
  const isIndex = heading.href === '/'
  const firstPage = !pagination || pagination.page === 1
  const lead = firstPage ? posts[0] : undefined
  const rest = lead ? posts.slice(1) : posts

  return (
    <div className="index ooo-journal">
      <div className="ooo-page-head">
        <p className="ooo-eyebrow">{firstPage ? 'The latest stories' : `Page ${pagination?.page}`}</p>
        {isIndex ? (
          <>
            <h1 className="index-title">
              <Link href={heading.href}>{heading.text}</Link>
            </h1>
            <p aria-hidden="true" className="ooo-page-title">
              The Journal
            </p>
          </>
        ) : (
          <h1 className="ooo-page-title">{heading.text}</h1>
        )}
      </div>
      {lead ? <LeadStory post={lead} settings={settings} /> : null}
      {rest.length ? (
        <section aria-label="More stories" className="ooo-tiles ooo-tiles--grid">
          {rest.map((post, i) => (
            <Tile excerpt index={i % 3} key={post.id} level="h2" post={post} />
          ))}
        </section>
      ) : null}
      {!posts.length ? <p className="ooo-empty">New stories are on their way.</p> : null}
      <Pagination pagination={pagination} />
    </div>
  )
}

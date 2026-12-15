import React from 'react'

import { WithAdRail } from '../../base/AdRail'
import { Pagination } from '../../base/Pagination'
import type { ArchiveTemplateProps } from '../../contract'
import { Tile } from '../Card'

/** Category, tag, author and date archives: a centred display heading over a grid of tiles. */
export function Archive({ ads, author, description, kind, label, pagination, posts, title }: ArchiveTemplateProps) {
  return (
    <WithAdRail ads={ads}>
    <div className={`index ooo-archive archive-${kind}`}>
      <div className="ooo-page-head">
        <p className="ooo-eyebrow">{label}</p>
        {author?.avatar ? (
          <img
            alt={author.avatar.alt || ''}
            className="ooo-avatar"
            height={author.avatar.height}
            src={author.avatar.url}
            width={author.avatar.width}
          />
        ) : null}
        <h1 className="archive-title ooo-page-title">{title}</h1>
        {description ? <p className="ooo-page-dek">{description}</p> : null}
      </div>
      {posts.length ? (
        <section aria-label="Posts" className="ooo-tiles ooo-tiles--grid">
          {posts.map((post, i) => (
            <Tile excerpt index={i % 3} key={post.id} level="h2" post={post} />
          ))}
        </section>
      ) : (
        <p className="ooo-empty">No stories here yet.</p>
      )}
      <Pagination pagination={pagination} />
    </div>
    </WithAdRail>
  )
}

import React from 'react'

import { WithAdRail } from '../../base/AdRail'
import { Pagination } from '../../base/Pagination'
import type { ArchiveTemplateProps } from '../../contract'
import { Card } from '../Card'

/** Archives as a card grid under a large term heading. */
export function Archive({
  ads,
  author,
  description,
  kind,
  label,
  pagination,
  posts,
  settings,
  title,
}: ArchiveTemplateProps) {
  return (
    <WithAdRail ads={ads}>
    <div className={`index mag-archive archive-${kind}`}>
      <div className="mag-archive-header">
        <p className="mag-kicker">{label}</p>
        {author?.avatar ? (
          <img
            alt={author.avatar.alt || ''}
            className="mag-avatar"
            height={author.avatar.height}
            src={author.avatar.url}
            width={author.avatar.width}
          />
        ) : null}
        <h1 className="archive-title">{title}</h1>
        {description ? <p className="mag-excerpt">{description}</p> : null}
      </div>
      {posts.length ? (
        <section aria-label="Posts" className="mag-grid">
          {posts.map((post) => (
            <Card key={post.id} post={post} settings={settings} />
          ))}
        </section>
      ) : (
        <p className="mag-excerpt">No posts found here yet.</p>
      )}
      <Pagination pagination={pagination} />
    </div>
    </WithAdRail>
  )
}

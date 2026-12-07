import React from 'react'

import { Pagination } from '../../base/Pagination'
import type { ArchiveTemplateProps } from '../../contract'
import { Card } from '../Card'

/** Archives as short cards under a centred display heading. */
export function Archive({
  author,
  description,
  kind,
  label,
  pagination,
  posts,
  title,
}: ArchiveTemplateProps) {
  return (
    <div className={`index ooo-archive archive-${kind}`}>
      <div className="ooo-archive-header">
        <p className="ooo-kicker">{label}</p>
        {author?.avatar ? (
          <img
            alt={author.avatar.alt || ''}
            className="ooo-avatar"
            height={author.avatar.height}
            src={author.avatar.url}
            width={author.avatar.width}
          />
        ) : null}
        <h1 className="archive-title">{title}</h1>
        {description ? <p className="ooo-excerpt">{description}</p> : null}
      </div>
      {posts.length ? (
        <section aria-label="Posts" className="ooo-grid">
          {posts.map((post) => (
            <Card key={post.id} post={post} />
          ))}
        </section>
      ) : (
        <p className="ooo-excerpt ooo-empty">No posts found here yet.</p>
      )}
      <Pagination pagination={pagination} />
    </div>
  )
}

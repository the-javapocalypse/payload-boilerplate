import React from 'react'

import type { ArchiveTemplateProps } from '../../contract'
import { WithAdRail } from '../AdRail'
import { Pagination } from '../Pagination'
import { PostList } from '../PostList'

/** Category, tag, author and date archives: a visible h1 with the term name, then the post list. */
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
    <div className={`index archive archive-${kind}`}>
      {/* A div, not a header element: Appearance paints bare header elements. */}
      <div className="archive-header">
        <p className="archive-label">{label}</p>
        {author?.avatar ? (
          <img
            alt={author.avatar.alt || ''}
            className="archive-avatar"
            height={author.avatar.height}
            src={author.avatar.url}
            width={author.avatar.width}
          />
        ) : null}
        <h1 className="archive-title">{title}</h1>
        {description ? <p className="dek archive-description">{description}</p> : null}
      </div>
      <PostList empty="No posts found here yet." posts={posts} settings={settings} />
      <Pagination pagination={pagination} />
    </div>
    </WithAdRail>
  )
}

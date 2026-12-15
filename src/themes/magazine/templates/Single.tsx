import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import { RenderLayout } from '@/frontend/RenderLayout'

import type { SingleTemplateProps } from '../../contract'
import { ArticleBody } from '../../base/ArticleBody'
import { WithAdRail } from '../../base/AdRail'
import { PostNavigation } from '../../base/PostNavigation'
import { Single as BaseSingle } from '../../base/templates/Single'

/**
 * Headline block (a div, not a header: Appearance paints every header element), then a full-bleed hero, then a 760px article column. Drafts without a post and
 * password-locked posts reuse the base markup.
 */
export function Single(props: SingleTemplateProps) {
  const {
    adjacent,
    ads,
    author,
    blocks,
    categories,
    commentsSlot,
    date,
    hero,
    isDraft,
    locked,
    post,
    readingTime,
  } = props
  if (!post || locked) return <BaseSingle {...props} />

  const layout = post.layout ?? []

  return (
    <WithAdRail ads={ads}>
      <article
        className="article mag-article"
        {...payloadEditable.scope({ collection: 'posts', id: post.id })}
      >
        <div className="mag-article-head">
          {categories ? <p className="mag-kicker">{categories}</p> : null}
          <h1 {...payloadEditable('title')}>{post.title}</h1>
          {post.excerpt ? (
            <p className="dek" {...payloadEditable('excerpt')}>
              {post.excerpt}
            </p>
          ) : isDraft ? (
            <p className="dek" {...payloadEditable('excerpt')}>
              Standfirst
            </p>
          ) : null}
          <p className="meta-line">
            <span {...payloadEditable('author')}>{author}</span>
            {date ? (
              <time dateTime={post.publishedAt ?? undefined}>{date}</time>
            ) : (
              <span>Unpublished</span>
            )}
            <span>{readingTime || '1 min'}</span>
          </p>
        </div>
        {hero ? (
          <figure className="mag-hero">
            <img
              alt={hero.alt}
              height={hero.height}
              src={hero.url}
              width={hero.width}
              {...payloadEditable('hero')}
            />
          </figure>
        ) : isDraft ? (
          <p className="hero-empty" {...payloadEditable('hero')}>
            Hero image
          </p>
        ) : null}
        <div className="mag-article-body">
          {layout.length ? (
            <RenderLayout blocks={blocks} layout={layout} />
          ) : post.content ? (
            <div {...payloadEditable('content')}>
              <ArticleBody data={post.content} />
            </div>
          ) : isDraft ? (
            <div {...payloadEditable.container('layout')}>
              <p className="dek">Body</p>
            </div>
          ) : null}
        </div>
      </article>
      <PostNavigation adjacent={adjacent} />
      {commentsSlot}
    </WithAdRail>
  )
}

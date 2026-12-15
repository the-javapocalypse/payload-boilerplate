import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import { RenderLayout } from '@/frontend/RenderLayout'

import type { SingleTemplateProps } from '../../contract'
import { WithAdRail } from '../AdRail'
import { PostNavigation } from '../PostNavigation'
import { ArticleBody } from '../ArticleBody'

function PostLocked({
  locked,
  title,
}: {
  locked: NonNullable<SingleTemplateProps['locked']>
  title: string
}) {
  return (
    <article className="article post-locked">
      <h1>Protected: {title}</h1>
      <p className="dek">This post is password protected. Enter the password to read it.</p>
      <form action={locked.action} className="post-password-form">
        <label>
          Password
          <input autoComplete="off" name="password" required type="password" />
        </label>
        <button data-btn type="submit">Unlock</button>
        {locked.failed ? (
          <p className="post-password-error" role="alert">
            That password is not correct.
          </p>
        ) : null}
      </form>
    </article>
  )
}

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

  if (!post) {
    return (
      <article className="article">
        <h1>Draft preview</h1>
        <p className="dek">Start typing a title to see your post here.</p>
      </article>
    )
  }

  if (locked) return <PostLocked locked={locked} title={post.title} />

  const layout = post.layout ?? []

  return (
    <WithAdRail ads={ads}>
      <article className="article" {...payloadEditable.scope({ collection: 'posts', id: post.id })}>
        <h1 {...payloadEditable('title')}>{post.title}</h1>
        <p className="meta-line">
          {date ? (
            <time dateTime={post.publishedAt ?? undefined}>{date}</time>
          ) : (
            <span>Unpublished</span>
          )}
          {categories ? <span className="kicker">{categories}</span> : null}
          <span {...payloadEditable('author')}>{author}</span>
          <span>{readingTime || '1 min'}</span>
        </p>
        {post.excerpt ? (
          <p className="dek" {...payloadEditable('excerpt')}>
            {post.excerpt}
          </p>
        ) : isDraft ? (
          <p className="dek" {...payloadEditable('excerpt')}>
            Standfirst
          </p>
        ) : null}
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
        {hero ? (
          <img
            alt={hero.alt}
            className="hero"
            data-img
            height={hero.height}
            src={hero.url}
            width={hero.width}
            {...payloadEditable('hero')}
          />
        ) : isDraft ? (
          <p className="hero-empty" {...payloadEditable('hero')}>
            Hero image
          </p>
        ) : null}
      </article>
      <PostNavigation adjacent={adjacent} />
      {commentsSlot}
    </WithAdRail>
  )
}

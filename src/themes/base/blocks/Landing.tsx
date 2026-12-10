import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import { LatestPostsQuery } from '@/frontend/LatestPostsQuery'
import { mediaImage, mediaSrcSet } from '@/utilities/mediaSize'

import type { BlockComponent } from '../../contract'
import { captionLines, postHref, postTitle, primaryCategory } from '../postParts'

/**
 * Neutral renderers of the landing-page sections (hero, feature circles, latest posts). Every
 * theme inherits them; a theme restyles them with CSS or overrides them (see `ooo`).
 */

/** The hero's search bar: a GET form to `/search`, so it works without JavaScript. */
export function AskBar({
  className = 'ask-bar',
  id,
  path,
  placeholder,
}: {
  className?: string
  id: string
  path: string
  placeholder: string
}) {
  return (
    <form action="/search" className={className} method="get" role="search">
      <label className="screen-reader-text" htmlFor={id}>
        {placeholder}
      </label>
      <input
        autoComplete="off"
        id={id}
        name="q"
        placeholder={placeholder}
        type="search"
        {...payloadEditable(`${path}.searchPlaceholder`)}
      />
      <button data-btn type="submit">
        Search
      </button>
    </form>
  )
}

export const HeroBlock: BlockComponent<'hero'> = ({ block, index, path }) => {
  const image = mediaImage(block.image, 'large')
  const srcSet = mediaSrcSet(block.image)
  const lines = captionLines(block.caption)
  const placeholder = block.searchPlaceholder || 'Where should we take you?'

  return (
    <section className="hero-block" data-height={block.height || 'screen'}>
      {image ? (
        <img
          alt={image.alt}
          className="hero-block-image"
          data-img
          decoding="async"
          fetchPriority={index === 0 ? 'high' : undefined}
          height={image.height}
          loading={index === 0 ? 'eager' : 'lazy'}
          sizes="100vw"
          src={image.url}
          srcSet={srcSet ?? undefined}
          width={image.width}
          {...payloadEditable(`${path}.image`)}
        />
      ) : (
        <div className="media-empty" {...payloadEditable(`${path}.image`)}>
          Background image
        </div>
      )}
      <div className="hero-block-copy">
        {block.eyebrow ? (
          <p className="hero-block-eyebrow" {...payloadEditable(`${path}.eyebrow`)}>
            {block.eyebrow}
          </p>
        ) : null}
        {block.headline ? <h2 {...payloadEditable(`${path}.headline`)}>{block.headline}</h2> : null}
        {block.standfirst ? (
          <p className="hero-block-standfirst" {...payloadEditable(`${path}.standfirst`)}>
            {block.standfirst}
          </p>
        ) : null}
        {block.showSearch !== false ? (
          <AskBar id={`hero-search-${index}`} path={path} placeholder={placeholder} />
        ) : null}
      </div>
      {lines.length ? (
        <p className="hero-block-caption" {...payloadEditable(`${path}.caption`)}>
          {lines.map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </p>
      ) : null}
      {block.showScrollCue !== false ? (
        <a className="hero-block-cue" href={`#after-hero-${index}`}>
          <span aria-hidden="true">↓</span>
          <span className="screen-reader-text">Skip to the content below</span>
        </a>
      ) : null}
      <span className="hero-block-end" id={`after-hero-${index}`} />
    </section>
  )
}

export const FeatureCirclesBlock: BlockComponent<'featureCircles'> = ({ block, path }) => {
  const items = block.items ?? []
  const Title = block.heading ? 'h3' : 'h2'

  return (
    <section className="feature-circles">
      {block.heading ? <h2 {...payloadEditable(`${path}.heading`)}>{block.heading}</h2> : null}
      <ul className="feature-circles-list">
        {items.map((item, i) => {
          const image = mediaImage(item.image, 'medium')
          const itemPath = `${path}.items.${i}`
          const body = (
            <>
              <span className="feature-circle-media">
                {image ? (
                  <img
                    alt={image.alt}
                    data-img
                    height={image.height}
                    loading="lazy"
                    src={image.url}
                    width={image.width}
                    {...payloadEditable(`${itemPath}.image`)}
                  />
                ) : (
                  <span className="media-empty" {...payloadEditable(`${itemPath}.image`)}>
                    Image
                  </span>
                )}
              </span>
              {item.label ? (
                <span className="feature-circle-label" {...payloadEditable(`${itemPath}.label`)}>
                  {item.label}
                </span>
              ) : null}
              {item.title ? (
                <Title className="feature-circle-title" {...payloadEditable(`${itemPath}.title`)}>
                  {item.title}
                </Title>
              ) : null}
            </>
          )
          return (
            <li className="feature-circle" key={item.id || i}>
              {item.url ? (
                <a className="feature-circle-link" href={item.url}>
                  {body}
                </a>
              ) : (
                body
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export const LatestPostsBlock: BlockComponent<'latestPosts'> = ({ block, path }) => (
  <section className="latest-posts">
    {block.eyebrow || block.heading || block.viewAllUrl ? (
      <div className="latest-posts-head">
        {block.eyebrow ? (
          <p className="latest-posts-eyebrow" {...payloadEditable(`${path}.eyebrow`)}>
            {block.eyebrow}
          </p>
        ) : null}
        {block.heading ? <h2 {...payloadEditable(`${path}.heading`)}>{block.heading}</h2> : null}
        {block.viewAllUrl ? (
          <a className="latest-posts-all" data-link href={block.viewAllUrl} {...payloadEditable(`${path}.viewAllLabel`)}>
            {block.viewAllLabel || 'View all'}
          </a>
        ) : null}
      </div>
    ) : null}
    <LatestPostsQuery block={block}>
      {(posts) =>
        posts.length ? (
          <ul className="latest-posts-grid">
            {posts.map((post) => {
              const image = mediaImage(post.hero, 'medium')
              const label = primaryCategory(post)
              return (
                <li key={post.id}>
                  <a className="latest-posts-card" data-card href={postHref(post)}>
                    {image ? (
                      <img alt={image.alt} data-img height={image.height} loading="lazy" src={image.url} width={image.width} />
                    ) : null}
                    {label ? <span className="latest-posts-label">{label}</span> : null}
                    <span className="latest-posts-title">{postTitle(post)}</span>
                  </a>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="latest-posts-empty">No posts yet.</p>
        )
      }
    </LatestPostsQuery>
  </section>
)

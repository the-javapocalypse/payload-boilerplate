import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import { LatestPostsQuery } from '@/frontend/LatestPostsQuery'
import { mediaImage, mediaSrcSet } from '@/utilities/mediaSize'

import type { BlockComponent, BlockRenderers } from '../contract'
import { captionLines } from '../base/postParts'
import { Tile } from './Card'
import { ArrowDownIcon, ArrowIcon, SparkleIcon } from './icons'

const order = (i: number) => ({ '--i': i }) as React.CSSProperties

/**
 * Cinematic opening photograph. The headline is split into words (`.ooo-word`) so CSS can stagger
 * them in; the photograph eases from a slight zoom and drifts with the scroll (CSS only). The search
 * bar is a GET form to /search and the scroll cue an in-page link, so both work without JS.
 */
const Hero: BlockComponent<'hero'> = ({ block, index, path }) => {
  const image = mediaImage(block.image, 'large')
  const srcSet = mediaSrcSet(block.image)
  const lines = captionLines(block.caption)
  const words = (block.headline ?? '').split(/\s+/).filter(Boolean)
  const placeholder = block.searchPlaceholder || 'Where should we take you?'
  const lead = index === 0

  return (
    <section className="ooo-hero" data-height={block.height || 'screen'}>
      <div className="ooo-hero-media">
        {image ? (
          <img
            alt={image.alt}
            className="ooo-hero-img"
            data-img=""
            decoding="async"
            fetchPriority={lead ? 'high' : undefined}
            height={image.height}
            loading={lead ? 'eager' : 'lazy'}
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
      </div>
      <div aria-hidden="true" className="ooo-hero-shade" />
      <div className="ooo-hero-body">
        {block.eyebrow ? (
          <p className="ooo-eyebrow ooo-hero-eyebrow" {...payloadEditable(`${path}.eyebrow`)}>
            {block.eyebrow}
          </p>
        ) : null}
        {words.length ? (
          <h2 className="ooo-hero-title" {...payloadEditable(`${path}.headline`)}>
            {words.map((word, i) => (
              <React.Fragment key={i}>
                {i > 0 ? ' ' : null}
                <span className="ooo-word" style={order(i)}>
                  <span>{word}</span>
                </span>
              </React.Fragment>
            ))}
          </h2>
        ) : null}
        {block.standfirst ? (
          <p className="ooo-hero-standfirst" {...payloadEditable(`${path}.standfirst`)}>
            {block.standfirst}
          </p>
        ) : null}
        {block.showSearch !== false ? (
          <form action="/search" className="ooo-ask" method="get" role="search">
            <SparkleIcon />
            <label className="screen-reader-text" htmlFor={`ooo-ask-${index}`}>
              {placeholder}
            </label>
            <input
              autoComplete="off"
              id={`ooo-ask-${index}`}
              name="q"
              placeholder={placeholder}
              type="search"
              {...payloadEditable(`${path}.searchPlaceholder`)}
            />
            <button className="ooo-ask-go" data-magnetic="" type="submit">
              <ArrowIcon />
              <span className="screen-reader-text">Search</span>
            </button>
          </form>
        ) : null}
      </div>
      {lines.length ? (
        <p className="ooo-hero-caption" {...payloadEditable(`${path}.caption`)}>
          {lines.map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </p>
      ) : null}
      {block.showScrollCue !== false ? (
        <a className="ooo-hero-cue" data-magnetic="" href={`#after-hero-${index}`}>
          <ArrowDownIcon />
          <span className="screen-reader-text">Skip to the stories below</span>
        </a>
      ) : null}
      <span className="ooo-hero-end" id={`after-hero-${index}`} />
    </section>
  )
}

/** Round-cropped features with small-caps labels and serif titles; they open up as they scroll in. */
const FeatureCircles: BlockComponent<'featureCircles'> = ({ block, path }) => {
  const items = block.items ?? []
  const Title = block.heading ? 'h3' : 'h2'

  return (
    <section className="ooo-circles">
      {block.heading ? (
        <h2 className="ooo-eyebrow ooo-circles-heading" {...payloadEditable(`${path}.heading`)}>
          {block.heading}
        </h2>
      ) : null}
      <ul className="ooo-circles-list" data-count={items.length}>
        {items.map((item, i) => {
          const image = mediaImage(item.image, 'medium')
          const srcSet = mediaSrcSet(item.image)
          const itemPath = `${path}.items.${i}`
          const body = (
            <>
              <span className="ooo-circle-media">
                {image ? (
                  <img
                    alt={image.alt}
                    data-img=""
                    decoding="async"
                    height={image.height}
                    loading="lazy"
                    sizes="(max-width: 781px) 72vw, 30vw"
                    src={image.url}
                    srcSet={srcSet ?? undefined}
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
                <span className="ooo-eyebrow ooo-circle-label" {...payloadEditable(`${itemPath}.label`)}>
                  {item.label}
                </span>
              ) : null}
              {item.title ? (
                <Title className="ooo-circle-title" {...payloadEditable(`${itemPath}.title`)}>
                  {item.title}
                </Title>
              ) : null}
              {item.url ? (
                <span aria-hidden="true" className="ooo-circle-arrow">
                  <ArrowIcon />
                </span>
              ) : null}
            </>
          )
          return (
            <li className="ooo-circle" key={item.id || i} style={order(i)}>
              {item.url ? (
                <a className="ooo-circle-link" href={item.url}>
                  {body}
                </a>
              ) : (
                <div className="ooo-circle-link">{body}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** "The Latest from OOO": eyebrow, serif heading, a "View all" link, then four story tiles. */
const LatestPosts: BlockComponent<'latestPosts'> = ({ block, path }) => (
  <section className="ooo-latest">
    {block.eyebrow || block.heading || block.viewAllUrl ? (
      <div className="ooo-section-head">
        <div className="ooo-section-titles">
          {block.eyebrow ? (
            <p className="ooo-eyebrow" {...payloadEditable(`${path}.eyebrow`)}>
              {block.eyebrow}
            </p>
          ) : null}
          {block.heading ? (
            <h2 className="ooo-section-title" {...payloadEditable(`${path}.heading`)}>
              {block.heading}
            </h2>
          ) : null}
        </div>
        {block.viewAllUrl ? (
          <a className="ooo-link-arrow" data-link="" data-magnetic="" href={block.viewAllUrl}>
            <span {...payloadEditable(`${path}.viewAllLabel`)}>{block.viewAllLabel || 'View all'}</span>
            <ArrowIcon />
          </a>
        ) : null}
      </div>
    ) : null}
    <LatestPostsQuery block={block}>
      {(posts) =>
        posts.length ? (
          <ul className="ooo-tiles" data-count={posts.length}>
            {posts.map((post, i) => (
              <li key={post.id}>
                <Tile index={i} level={block.heading ? 'h3' : 'h2'} post={post} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="ooo-empty">New stories are on their way.</p>
        )
      }
    </LatestPostsQuery>
  </section>
)

/**
 * Dark, full-bleed banner (inside a landing page) or a framed one (inside an article): photograph
 * under a soft scrim, eyebrow and serif heading at the left, an outlined button at the right. The
 * button keeps `data-btn`; the banner re-points `--primary` to white so every Customize button
 * variant stays legible on the photograph.
 */
const CoverBanner: BlockComponent<'coverBanner'> = ({ block, path }) => {
  const image = mediaImage(block.image, 'large')
  const srcSet = mediaSrcSet(block.image)

  return (
    <section className={`ooo-cover${image ? ' ooo-cover--image' : ''}`}>
      <div className="ooo-cover-media">
        {image ? (
          <img
            alt={image.alt}
            data-img=""
            decoding="async"
            height={image.height}
            loading="lazy"
            sizes="100vw"
            src={image.url}
            srcSet={srcSet ?? undefined}
            width={image.width}
            {...payloadEditable(`${path}.image`)}
          />
        ) : (
          <div className="media-empty" {...payloadEditable(`${path}.image`)}>
            Cover image
          </div>
        )}
      </div>
      <div aria-hidden="true" className="ooo-cover-shade" />
      <div className="ooo-cover-body">
        <div className="ooo-cover-copy">
          {block.eyebrow ? (
            <p className="ooo-eyebrow" {...payloadEditable(`${path}.eyebrow`)}>
              {block.eyebrow}
            </p>
          ) : null}
          {block.heading ? (
            <h2 className="ooo-cover-title" {...payloadEditable(`${path}.heading`)}>
              {block.heading}
            </h2>
          ) : null}
        </div>
        {block.buttonText ? (
          block.buttonUrl ? (
            <a className="block-button ooo-cover-button" data-btn="" data-magnetic="" href={block.buttonUrl}>
              <span {...payloadEditable(`${path}.buttonText`)}>{block.buttonText}</span>
              <ArrowIcon />
            </a>
          ) : (
            <span className="block-button ooo-cover-button" data-btn="" {...payloadEditable(`${path}.buttonText`)}>
              {block.buttonText}
            </span>
          )
        ) : null}
      </div>
    </section>
  )
}

/**
 * Pull quote with the attribution in a `p.pull-quote-cite` instead of a bare `<footer>` (Appearance
 * paints every footer element, which turned the attribution into a dark bar).
 */
const PullQuote: BlockComponent<'pullQuote'> = ({ block, path }) => (
  <blockquote className="pull-quote">
    <p {...payloadEditable(`${path}.quote`)}>{block.quote}</p>
    {block.attribution ? (
      <p className="pull-quote-cite" {...payloadEditable(`${path}.attribution`)}>
        {block.attribution}
      </p>
    ) : null}
  </blockquote>
)

export const oooBlocks: BlockRenderers = {
  coverBanner: CoverBanner,
  featureCircles: FeatureCircles,
  hero: Hero,
  latestPosts: LatestPosts,
  pullQuote: PullQuote,
}

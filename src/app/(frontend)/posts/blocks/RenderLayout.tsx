import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import type { Post } from '@/payload-types'
import { mediaImage } from '@/utilities/mediaSize'

import { ArticleBody } from '../ArticleBody'

type LayoutBlock = NonNullable<Post['layout']>[number]

function rowId(id: number | string | null | undefined): string | null {
  if (id === null || id === undefined) return null
  return String(id)
}

function BlockButton({
  path,
  text,
  url,
}: {
  path: string
  text?: string | null
  url?: string | null
}) {
  if (!text) return null
  if (!url) {
    return (
      <span className="block-button" {...payloadEditable(path)}>
        {text}
      </span>
    )
  }

  return (
    <a className="block-button" href={url} {...payloadEditable(path)}>
      {text}
    </a>
  )
}

function MediaSlot({
  alt,
  label,
  path,
  src,
  width,
  height,
}: {
  alt?: string
  label: string
  path: string
  src?: string | null
  width?: number
  height?: number
}) {
  if (!src) {
    return (
      <div className="media-empty" {...payloadEditable(path)}>
        {label}
      </div>
    )
  }

  return <img alt={alt || ''} height={height} loading="lazy" src={src} width={width} {...payloadEditable(path)} />
}

function BlockView({
  block,
  dropCap,
  index,
}: {
  block: LayoutBlock
  dropCap: boolean
  index: number
}) {
  const path = `layout.${index}`

  switch (block.blockType) {
    case 'text':
      return block.content ? (
        <div {...payloadEditable(`${path}.content`)}>
          <ArticleBody data={block.content} dropCap={dropCap} />
        </div>
      ) : null
    case 'image': {
      const image = mediaImage(block.image)
      const width = block.width || 'content'
      return (
        <figure className={`block-image block-image--${width}`}>
          <MediaSlot
            alt={image?.alt}
            height={image?.height}
            label="Image"
            path={`${path}.image`}
            src={image?.url}
            width={image?.width}
          />
          {block.caption ? (
            <figcaption {...payloadEditable(`${path}.caption`)}>{block.caption}</figcaption>
          ) : null}
        </figure>
      )
    }
    case 'pullQuote':
      return (
        <blockquote className="pull-quote">
          <p {...payloadEditable(`${path}.quote`)}>{block.quote}</p>
          {block.attribution ? (
            <footer {...payloadEditable(`${path}.attribution`)}>{block.attribution}</footer>
          ) : null}
        </blockquote>
      )
    case 'callout':
      return (
        <aside className="callout">
          {block.title ? <h2 {...payloadEditable(`${path}.title`)}>{block.title}</h2> : null}
          {block.text ? <p {...payloadEditable(`${path}.text`)}>{block.text}</p> : null}
        </aside>
      )
    case 'twoColumns':
      return (
        <div className="two-columns">
          <div {...payloadEditable(`${path}.left`)}>{block.left}</div>
          <div {...payloadEditable(`${path}.right`)}>{block.right}</div>
        </div>
      )
    case 'gallery':
      return (
        <section className="gallery">
          {block.heading ? <h2 {...payloadEditable(`${path}.heading`)}>{block.heading}</h2> : null}
          {block.paragraph ? (
            <p {...payloadEditable(`${path}.paragraph`)}>{block.paragraph}</p>
          ) : null}
          <BlockButton path={`${path}.buttonText`} text={block.buttonText} url={block.buttonUrl} />
          <div className="gallery-grid">
            {(block.images || []).map((item, imageIndex) => {
              const image = mediaImage(item.image, 'medium')
              return (
                <figure key={item.id || imageIndex}>
                  <MediaSlot
                    alt={image?.alt}
                    height={image?.height}
                    label="Image"
                    path={`${path}.images.${imageIndex}.image`}
                    src={image?.url}
                    width={image?.width}
                  />
                  {item.caption ? (
                    <figcaption {...payloadEditable(`${path}.images.${imageIndex}.caption`)}>
                      {item.caption}
                    </figcaption>
                  ) : null}
                </figure>
              )
            })}
          </div>
        </section>
      )
    case 'intro': {
      const image = mediaImage(block.image)
      return (
        <section className="intro-block">
          <div>
            {block.heading ? <h2 {...payloadEditable(`${path}.heading`)}>{block.heading}</h2> : null}
            {block.standfirst ? (
              <p {...payloadEditable(`${path}.standfirst`)}>{block.standfirst}</p>
            ) : null}
          </div>
          <MediaSlot
            alt={image?.alt}
            height={image?.height}
            label="Image"
            path={`${path}.image`}
            src={image?.url}
            width={image?.width}
          />
        </section>
      )
    }
    case 'coverBanner': {
      const image = mediaImage(block.image)
      return (
        <section className={`cover-banner${image ? ' cover-banner--image' : ''}`}>
          {image ? (
            <img
              alt={image.alt}
              height={image.height}
              src={image.url}
              width={image.width}
              {...payloadEditable(`${path}.image`)}
            />
          ) : (
            <div className="media-empty" {...payloadEditable(`${path}.image`)}>
              Cover image
            </div>
          )}
          <div className="cover-copy">
            {block.heading ? <h2 {...payloadEditable(`${path}.heading`)}>{block.heading}</h2> : null}
            <BlockButton path={`${path}.buttonText`} text={block.buttonText} url={block.buttonUrl} />
          </div>
        </section>
      )
    }
    case 'callToAction':
      return (
        <section className="cta">
          {block.heading ? <h2 {...payloadEditable(`${path}.heading`)}>{block.heading}</h2> : null}
          {block.paragraph ? (
            <p {...payloadEditable(`${path}.paragraph`)}>{block.paragraph}</p>
          ) : null}
          <BlockButton path={`${path}.buttonText`} text={block.buttonText} url={block.buttonUrl} />
        </section>
      )
    default:
      return null
  }
}

export function RenderLayout({ layout }: { layout: NonNullable<Post['layout']> }) {
  let seenText = false

  return (
    <div className="layout" {...payloadEditable.container('layout')}>
      {layout.map((block, index) => {
        const dropCap = block.blockType === 'text' && !seenText
        if (block.blockType === 'text') seenText = true

        return (
          <section
            className={`block block-${block.blockType}`}
            key={block.id || index}
            {...payloadEditable(`layout.${index}`, {
              row: { blockType: block.blockType, id: rowId(block.id) },
            })}
          >
            <BlockView block={block} dropCap={dropCap} index={index} />
          </section>
        )
      })}
    </div>
  )
}

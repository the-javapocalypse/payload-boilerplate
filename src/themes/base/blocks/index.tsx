import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import { FormBlockServer } from '@/frontend/forms/FormBlockServer'
import { mediaImage } from '@/utilities/mediaSize'

import type { BlockComponent, ResolvedBlockRenderers } from '../../contract'
import { ArticleBody } from '../ArticleBody'
import { AdSlotBlock } from './AdSlot'
import { EmbedBlock } from './Embed'
import { HtmlBlock } from './Html'
import { FeatureCirclesBlock, HeroBlock, LatestPostsBlock } from './Landing'
import { ReusableBlockRenderer } from './ReusableBlock'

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
      <span className="block-button" data-btn {...payloadEditable(path)}>
        {text}
      </span>
    )
  }

  return (
    <a className="block-button" data-btn href={url} {...payloadEditable(path)}>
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

  return (
    <img
      alt={alt || ''}
      data-img
      height={height}
      loading="lazy"
      src={src}
      width={width}
      {...payloadEditable(path)}
    />
  )
}

const TextBlock: BlockComponent<'text'> = ({ block, dropCap, path }) =>
  block.content ? (
    <div {...payloadEditable(`${path}.content`)}>
      <ArticleBody data={block.content} dropCap={dropCap} />
    </div>
  ) : null

const ImageBlock: BlockComponent<'image'> = ({ block, path }) => {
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

const PullQuoteBlock: BlockComponent<'pullQuote'> = ({ block, path }) => (
  <blockquote className="pull-quote">
    <p {...payloadEditable(`${path}.quote`)}>{block.quote}</p>
    {block.attribution ? (
      <footer {...payloadEditable(`${path}.attribution`)}>{block.attribution}</footer>
    ) : null}
  </blockquote>
)

const CalloutBlock: BlockComponent<'callout'> = ({ block, path }) => (
  <aside className="callout" data-card>
    {block.title ? <h2 {...payloadEditable(`${path}.title`)}>{block.title}</h2> : null}
    {block.text ? <p {...payloadEditable(`${path}.text`)}>{block.text}</p> : null}
  </aside>
)

const TwoColumnsBlock: BlockComponent<'twoColumns'> = ({ block, path }) => (
  <div className="two-columns">
    <div {...payloadEditable(`${path}.left`)}>{block.left}</div>
    <div {...payloadEditable(`${path}.right`)}>{block.right}</div>
  </div>
)

const GalleryBlock: BlockComponent<'gallery'> = ({ block, path }) => (
  <section className="gallery">
    {block.heading ? <h2 {...payloadEditable(`${path}.heading`)}>{block.heading}</h2> : null}
    {block.paragraph ? <p {...payloadEditable(`${path}.paragraph`)}>{block.paragraph}</p> : null}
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

const IntroBlock: BlockComponent<'intro'> = ({ block, path }) => {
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

const CoverBannerBlock: BlockComponent<'coverBanner'> = ({ block, path }) => {
  const image = mediaImage(block.image)
  return (
    <section className={`cover-banner${image ? ' cover-banner--image' : ''}`}>
      {image ? (
        <img
          alt={image.alt}
          data-img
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
        {block.eyebrow ? (
          <p className="cover-eyebrow" {...payloadEditable(`${path}.eyebrow`)}>
            {block.eyebrow}
          </p>
        ) : null}
        {block.heading ? <h2 {...payloadEditable(`${path}.heading`)}>{block.heading}</h2> : null}
        <BlockButton path={`${path}.buttonText`} text={block.buttonText} url={block.buttonUrl} />
      </div>
    </section>
  )
}

const CallToActionBlock: BlockComponent<'callToAction'> = ({ block, path }) => (
  <section className="cta">
    {block.heading ? <h2 {...payloadEditable(`${path}.heading`)}>{block.heading}</h2> : null}
    {block.paragraph ? <p {...payloadEditable(`${path}.paragraph`)}>{block.paragraph}</p> : null}
    <BlockButton path={`${path}.buttonText`} text={block.buttonText} url={block.buttonUrl} />
  </section>
)

const FormBlock: BlockComponent<'formBlock'> = ({ block, path }) => (
  <FormBlockServer form={block.form} intro={block.intro} path={path} />
)

export const baseBlocks: ResolvedBlockRenderers = {
  adSlot: AdSlotBlock,
  callToAction: CallToActionBlock,
  callout: CalloutBlock,
  coverBanner: CoverBannerBlock,
  embed: EmbedBlock,
  featureCircles: FeatureCirclesBlock,
  formBlock: FormBlock,
  gallery: GalleryBlock,
  hero: HeroBlock,
  html: HtmlBlock,
  image: ImageBlock,
  intro: IntroBlock,
  latestPosts: LatestPostsBlock,
  pullQuote: PullQuoteBlock,
  reusableBlock: ReusableBlockRenderer,
  text: TextBlock,
  twoColumns: TwoColumnsBlock,
}

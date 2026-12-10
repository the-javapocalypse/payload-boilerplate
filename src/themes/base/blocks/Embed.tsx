import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import { resolveEmbed } from '@/frontend/embed'
import { ASPECT_RATIOS, type ResolvedEmbed } from '@/utilities/embed'

import type { BlockComponent } from '../../contract'

/** Pure markup for a resolved embed. The iframe is rebuilt here from an allowlisted `src` only. */
export function EmbedView({
  aspect,
  caption,
  captionPath,
  embed,
}: {
  aspect?: string | null
  caption?: string | null
  captionPath?: string
  embed: ResolvedEmbed
}) {
  const ratio = aspect && aspect in ASPECT_RATIOS ? ASPECT_RATIOS[aspect as keyof typeof ASPECT_RATIOS] : null
  const captionProps = captionPath ? payloadEditable(captionPath) : {}

  if (embed.kind === 'link') {
    return (
      <figure className="block-embed block-embed--link">
        <a className="embed-card" data-card href={embed.url} rel="noopener noreferrer nofollow" target="_blank">
          <span className="embed-card-title">{embed.title}</span>
          <span className="embed-card-url">{embed.url}</span>
        </a>
        {caption ? <figcaption {...captionProps}>{caption}</figcaption> : null}
      </figure>
    )
  }

  const style: React.CSSProperties =
    aspect === 'auto'
      ? { height: embed.height ?? 352 }
      : { aspectRatio: ratio ?? ASPECT_RATIOS['16:9'] }

  return (
    <figure className={`block-embed block-embed--iframe block-embed--${(aspect || '16:9').replace(':', 'x')}`}>
      <div className="embed-frame" style={style}>
        <iframe
          allow="fullscreen; picture-in-picture; encrypted-media"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
          src={embed.src}
          title={embed.title}
        />
      </div>
      {caption ? <figcaption {...captionProps}>{caption}</figcaption> : null}
    </figure>
  )
}

export const EmbedBlock: BlockComponent<'embed'> = async ({ block, path }) => {
  const embed = await resolveEmbed(block.url)
  if (!embed) return null
  return <EmbedView aspect={block.aspect} caption={block.caption} captionPath={`${path}.caption`} embed={embed} />
}

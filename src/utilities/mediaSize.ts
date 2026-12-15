import type { Media } from '@/payload-types'

export type MediaSizeName = 'thumbnail' | 'medium' | 'large' | 'og'

export type ResolvedImage = {
  alt: string
  height?: number
  url: string
  width?: number
}

/**
 * Picks the named size when it was generated, otherwise the original file. Media uploaded before
 * image sizes existed has null size URLs, so the fallback matters.
 */
export function mediaImage(
  media: string | Media | null | undefined,
  size: MediaSizeName = 'large',
): ResolvedImage | null {
  if (!media || typeof media === 'string') return null
  // Media can hold video (custom ads); an <img> cannot show it.
  if (media.mimeType && !media.mimeType.startsWith('image/')) return null
  const variant = media.sizes?.[size]
  if (variant?.url) {
    return {
      alt: media.alt,
      height: variant.height ?? undefined,
      url: variant.url,
      width: variant.width ?? undefined,
    }
  }
  if (!media.url) return null
  return {
    alt: media.alt,
    height: media.height ?? undefined,
    url: media.url,
    width: media.width ?? undefined,
  }
}

/**
 * A `srcset` built from the generated widths (thumbnail, medium, large) plus the original, so the
 * browser can fetch the smallest file that fills the slot. Null without a usable image. The `og`
 * crop is skipped: it has a different aspect ratio.
 */
export function mediaSrcSet(media: string | Media | null | undefined): string | null {
  if (!media || typeof media === 'string') return null
  if (media.mimeType && !media.mimeType.startsWith('image/')) return null
  const candidates = new Map<number, string>()
  for (const name of ['thumbnail', 'medium', 'large'] as const) {
    const variant = media.sizes?.[name]
    if (variant?.url && variant.width) candidates.set(variant.width, variant.url)
  }
  if (media.url && media.width) candidates.set(media.width, media.url)
  if (!candidates.size) return null
  return [...candidates.entries()]
    .sort(([a], [b]) => a - b)
    .map(([width, url]) => `${url} ${width}w`)
    .join(', ')
}

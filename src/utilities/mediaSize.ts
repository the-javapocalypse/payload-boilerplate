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
  media: number | Media | null | undefined,
  size: MediaSizeName = 'large',
): ResolvedImage | null {
  if (!media || typeof media === 'number') return null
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

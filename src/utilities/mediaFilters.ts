import type { Where } from 'payload'

/** `filterOptions` for upload fields that render as an image (media can now also hold video). */
export const imageOnly = (): Where => ({ mimeType: { like: 'image/' } })

/** Media that can be an ad: images and videos. */
export const imageOrVideo = (): Where => ({
  or: [{ mimeType: { like: 'image/' } }, { mimeType: { like: 'video/' } }],
})

/** Image formats allowed in custom ads (no SVG, TIFF, BMP and so on). */
export const AD_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'] as const
/** Video formats allowed in custom ads. */
export const AD_VIDEO_TYPES = ['video/mp4', 'video/webm'] as const

/** `filterOptions` for the creative's image or video: JPEG, PNG, WebP, GIF, AVIF, MP4 or WebM only. */
export const adImageOrVideo = (): Where => ({ mimeType: { in: [...AD_IMAGE_TYPES, ...AD_VIDEO_TYPES] } })

/** `filterOptions` for a creative's poster: the ad image formats. */
export const adImageOnly = (): Where => ({ mimeType: { in: [...AD_IMAGE_TYPES] } })

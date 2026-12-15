import type { Where } from 'payload'

/** `filterOptions` for upload fields that render as an image (media can now also hold video). */
export const imageOnly = (): Where => ({ mimeType: { like: 'image/' } })

/** Media that can be an ad: images and videos. */
export const imageOrVideo = (): Where => ({
  or: [{ mimeType: { like: 'image/' } }, { mimeType: { like: 'video/' } }],
})

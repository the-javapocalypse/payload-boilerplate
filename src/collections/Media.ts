import type { CollectionConfig } from 'payload'

import { canUploadMedia, isAdminOrEditor } from '../access'
import { mediaResponseHeaders } from '../utilities/mediaCache'

export const Media: CollectionConfig = {
  slug: 'media',
  folders: true,
  admin: {
    description: 'Images and videos you can use in posts, pages and custom ads. Uploads can be up to 50 MB (MP4 and WebM for video).',
    defaultColumns: ['filename', 'alt', 'mimeType', 'createdAt'],
    listSearchableFields: ['filename', 'alt', 'caption'],
    useAsTitle: 'filename',
  },
  access: {
    read: () => true,
    create: canUploadMedia,
    update: isAdminOrEditor,
    delete: isAdminOrEditor,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    {
      name: 'caption',
      type: 'textarea',
    },
  ],
  upload: {
    // Tests set MEDIA_DIR so uploads never land in the real ./media folder; unset keeps Payload's default.
    ...(process.env.MEDIA_DIR ? { staticDir: process.env.MEDIA_DIR } : {}),
    // Images plus the video formats custom ads use. Payload skips imageSizes/crop for non-images.
    mimeTypes: ['image/*', 'video/mp4', 'video/webm'],
    // Files are served by the function (private bucket): let browsers and the CDN cache them.
    modifyResponseHeaders: mediaResponseHeaders,
    focalPoint: true,
    crop: true,
    imageSizes: [
      { name: 'thumbnail', width: 300 },
      { name: 'medium', width: 768 },
      { name: 'large', width: 1280 },
      { name: 'og', width: 1200, height: 630, position: 'centre' },
    ],
  },
}

import type { CollectionConfig } from 'payload'

import { canUploadMedia, isAdminOrEditor } from '../access'

export const Media: CollectionConfig = {
  slug: 'media',
  folders: true,
  admin: {
    description: 'Images and files you can use in posts and pages.',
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

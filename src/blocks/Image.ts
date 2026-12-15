import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'
import { imageOnly } from '../utilities/mediaFilters'

export const ImageBlock: Block = withBlockPresentation(
  {
    slug: 'image',
    labels: {
      singular: 'Image',
      plural: 'Images',
    },
    fields: [
      {
        name: 'image',
        type: 'upload',
        relationTo: 'media',
        filterOptions: imageOnly,
        label: 'Image',
      },
      {
        name: 'caption',
        type: 'text',
        label: 'Caption',
      },
      {
        name: 'width',
        type: 'select',
        label: 'Width',
        defaultValue: 'content',
        options: [
          { label: 'Content', value: 'content' },
          { label: 'Wide', value: 'wide' },
          { label: 'Full', value: 'full' },
        ],
      },
    ],
  },
  'Media',
)

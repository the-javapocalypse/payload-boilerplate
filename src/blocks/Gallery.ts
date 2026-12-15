import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'
import { imageOnly } from '../utilities/mediaFilters'

export const Gallery: Block = withBlockPresentation(
  {
    slug: 'gallery',
    labels: {
      singular: 'Gallery',
      plural: 'Galleries',
    },
    fields: [
      {
        name: 'heading',
        type: 'text',
        label: 'Heading',
      },
      {
        name: 'paragraph',
        type: 'textarea',
        label: 'Paragraph',
      },
      {
        name: 'buttonText',
        type: 'text',
        label: 'Button text',
      },
      {
        name: 'buttonUrl',
        type: 'text',
        label: 'Button URL',
      },
      {
        name: 'images',
        type: 'array',
        label: 'Images',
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
          },
          {
            name: 'caption',
            type: 'text',
            label: 'Caption',
          },
        ],
      },
    ],
  },
  'Media',
)

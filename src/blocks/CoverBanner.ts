import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'
import { imageOnly } from '../utilities/mediaFilters'

export const CoverBanner: Block = withBlockPresentation(
  {
    slug: 'coverBanner',
    labels: {
      singular: 'Cover banner',
      plural: 'Cover banners',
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
        name: 'eyebrow',
        type: 'text',
        label: 'Eyebrow',
        admin: { description: 'Optional small line above the heading, e.g. "The Magazine".' },
      },
      {
        name: 'heading',
        type: 'text',
        label: 'Heading',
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
    ],
  },
  'Sections',
)

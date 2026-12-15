import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'
import { imageOnly } from '../utilities/mediaFilters'

export const Intro: Block = withBlockPresentation(
  {
    slug: 'intro',
    labels: {
      singular: 'Intro',
      plural: 'Intros',
    },
    fields: [
      {
        name: 'heading',
        type: 'text',
        label: 'Heading',
      },
      {
        name: 'standfirst',
        type: 'textarea',
        label: 'Standfirst',
      },
      {
        name: 'image',
        type: 'upload',
        relationTo: 'media',
        filterOptions: imageOnly,
        label: 'Image',
      },
    ],
  },
  'Sections',
)

import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'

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
        label: 'Image',
      },
    ],
  },
  'Sections',
)

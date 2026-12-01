import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'

export const CallToAction: Block = withBlockPresentation(
  {
    slug: 'callToAction',
    labels: {
      singular: 'Call to action',
      plural: 'Calls to action',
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
    ],
  },
  'Sections',
)

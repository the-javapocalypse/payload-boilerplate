import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'

export const TwoColumns: Block = withBlockPresentation(
  {
    slug: 'twoColumns',
    labels: {
      singular: 'Two columns',
      plural: 'Two columns',
    },
    fields: [
      {
        name: 'left',
        type: 'textarea',
        label: 'Left column',
      },
      {
        name: 'right',
        type: 'textarea',
        label: 'Right column',
      },
    ],
  },
  'Writing',
)

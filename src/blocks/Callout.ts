import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'

export const Callout: Block = withBlockPresentation(
  {
    slug: 'callout',
    labels: {
      singular: 'Callout',
      plural: 'Callouts',
    },
    fields: [
      {
        name: 'title',
        type: 'text',
        label: 'Title',
      },
      {
        name: 'text',
        type: 'textarea',
        label: 'Text',
      },
    ],
  },
  'Writing',
)

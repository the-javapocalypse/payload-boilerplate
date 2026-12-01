import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'

export const PullQuote: Block = withBlockPresentation(
  {
    slug: 'pullQuote',
    labels: {
      singular: 'Pull quote',
      plural: 'Pull quotes',
    },
    fields: [
      {
        name: 'quote',
        type: 'textarea',
        label: 'Quote',
      },
      {
        name: 'attribution',
        type: 'text',
        label: 'Attribution',
      },
    ],
  },
  'Writing',
)

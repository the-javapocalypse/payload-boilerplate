import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'

export const Text: Block = withBlockPresentation(
  {
    slug: 'text',
    labels: {
      singular: 'Text',
      plural: 'Text blocks',
    },
    fields: [
      {
        name: 'content',
        type: 'richText',
        label: 'Text',
      },
    ],
  },
  'Writing',
)

import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'

/** Places one ad slot inside a post or page body. The ad itself is served by Google Ad Manager. */
export const AdSlot: Block = withBlockPresentation(
  {
    slug: 'adSlot',
    labels: {
      singular: 'Ad slot',
      plural: 'Ad slots',
    },
    fields: [
      {
        name: 'slotType',
        type: 'relationship',
        relationTo: 'ad-slot-types',
        required: true,
        admin: { description: 'The ad format to show here.' },
      },
      {
        name: 'slotIndex',
        type: 'text',
        admin: { description: 'Optional unique id (DOM id becomes ad-slot-<id>). Leave empty to generate one.' },
      },
    ],
  },
  'Advanced',
)

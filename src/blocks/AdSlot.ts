import type { Block } from 'payload'

import { validateSlotIndex } from '../ads/validation'
import { creativesField, sourceField } from '../collections/adCreativeFields'
import { withBlockPresentation } from './presentation'

/** Places one ad slot inside a post or page body. The ad is served by Google Ad Manager or is one of your custom ads. */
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
      sourceField(),
      creativesField('block'),
      {
        name: 'slotIndex',
        type: 'text',
        validate: validateSlotIndex,
        admin: {
          description:
            'Optional unique id (DOM id becomes ad-slot-<id>). Leave empty to generate one. Letters, numbers, hyphens and underscores only; must not start with "inread" or "b-" (reserved).',
        },
      },
    ],
  },
  'Advanced',
)

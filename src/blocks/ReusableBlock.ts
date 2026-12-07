import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'

/** Places a synced pattern (collection `reusable-blocks`). Editing the pattern updates every page that uses it. */
export const ReusableBlock: Block = withBlockPresentation(
  {
    slug: 'reusableBlock',
    labels: {
      singular: 'Synced pattern',
      plural: 'Synced patterns',
    },
    fields: [
      {
        name: 'pattern',
        type: 'relationship',
        relationTo: 'reusable-blocks',
        label: 'Pattern',
        admin: { description: 'Pick a synced pattern. Manage them under Posts > Synced patterns.' },
      },
    ],
  },
  'Sections',
)

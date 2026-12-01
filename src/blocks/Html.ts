import type { Block } from 'payload'

import { isAdminField } from '../access'
import { withBlockPresentation } from './presentation'

/**
 * Raw HTML, rendered as-is (like WordPress' Custom HTML block under `unfiltered_html`). Only
 * administrators can create or change the code; everyone else sees it read-only.
 */
export const Html: Block = withBlockPresentation(
  {
    slug: 'html',
    labels: {
      singular: 'Custom HTML',
      plural: 'Custom HTML',
    },
    fields: [
      {
        name: 'code',
        type: 'textarea',
        label: 'HTML',
        access: {
          create: isAdminField,
          update: isAdminField,
        },
        admin: {
          description:
            'Warning: this HTML is output unfiltered on the public site, scripts included. Only administrators can edit it. Never paste code you do not trust.',
          rows: 12,
        },
      },
    ],
  },
  'Advanced',
)

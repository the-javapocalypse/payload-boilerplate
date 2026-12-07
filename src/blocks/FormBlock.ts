import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'

/** Places a form (Forms collection, from the form-builder plugin) in the body. Rendered by `FormBlockServer`. */
export const FormBlock: Block = withBlockPresentation(
  {
    slug: 'formBlock',
    labels: {
      singular: 'Form',
      plural: 'Forms',
    },
    fields: [
      {
        name: 'form',
        type: 'relationship',
        relationTo: 'forms',
        label: 'Form',
        admin: { description: 'Pick a form. Build forms under Forms in the admin.' },
      },
      {
        name: 'intro',
        type: 'textarea',
        label: 'Intro text',
        admin: { description: 'Optional text shown above the form.' },
      },
    ],
  },
  'Sections',
)

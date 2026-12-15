import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'
import { imageOnly } from '../utilities/mediaFilters'

/**
 * A full-bleed opening photograph for landing pages (the home page). Optional eyebrow, headline and
 * standfirst, an optional search bar ("ask" bar, a plain GET form to /search) and a scroll cue.
 */
export const Hero: Block = withBlockPresentation(
  {
    slug: 'hero',
    labels: {
      singular: 'Hero',
      plural: 'Heroes',
    },
    admin: {
      custom: {
        description: 'Full-bleed opening photograph with an optional headline, search bar and scroll cue. Use it as the first block of a page.',
      },
    },
    fields: [
      {
        name: 'image',
        type: 'upload',
        relationTo: 'media',
        filterOptions: imageOnly,
        label: 'Background image',
        admin: { description: 'A wide landscape photograph, at least 2000px wide. It is cropped to fill the screen.' },
      },
      {
        name: 'eyebrow',
        type: 'text',
        label: 'Eyebrow',
        admin: { description: 'Small line above the headline, e.g. "The Winter Issue".' },
      },
      {
        name: 'headline',
        type: 'text',
        label: 'Headline',
      },
      {
        name: 'standfirst',
        type: 'textarea',
        label: 'Standfirst',
        admin: { description: 'One or two sentences under the headline.' },
      },
      {
        name: 'caption',
        type: 'textarea',
        label: 'Location caption',
        admin: {
          description: 'Where the photograph was taken. One item per line, e.g. the venue, then the coordinates.',
          rows: 2,
        },
      },
      {
        name: 'showSearch',
        type: 'checkbox',
        label: 'Show the search bar',
        defaultValue: true,
      },
      {
        name: 'searchPlaceholder',
        type: 'text',
        label: 'Search bar prompt',
        defaultValue: 'Where should we take you?',
        admin: { condition: (_, siblingData) => siblingData?.showSearch !== false },
      },
      {
        name: 'showScrollCue',
        type: 'checkbox',
        label: 'Show the scroll-down arrow',
        defaultValue: true,
      },
      {
        name: 'height',
        type: 'select',
        label: 'Height',
        defaultValue: 'screen',
        options: [
          { label: 'Full screen', value: 'screen' },
          { label: 'Tall (about three quarters of the screen)', value: 'tall' },
        ],
      },
    ],
  },
  'Sections',
)

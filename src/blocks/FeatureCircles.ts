import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'
import { imageOnly } from '../utilities/mediaFilters'

/** A row of up to four round-cropped photographs, each with a small label, a title and a link. */
export const FeatureCircles: Block = withBlockPresentation(
  {
    slug: 'featureCircles',
    labels: {
      singular: 'Feature circles',
      plural: 'Feature circles',
    },
    admin: {
      custom: {
        description: 'Up to four round photographs with a label, a title and a link: a row of featured stories or sections.',
      },
    },
    fields: [
      {
        name: 'heading',
        type: 'text',
        label: 'Heading',
        admin: { description: 'Optional. Shown small above the row; also names the section for screen readers.' },
      },
      {
        name: 'items',
        type: 'array',
        label: 'Features',
        labels: { singular: 'Feature', plural: 'Features' },
        minRows: 1,
        maxRows: 4,
        fields: [
          {
            name: 'image',
            type: 'upload',
            relationTo: 'media',
            filterOptions: imageOnly,
            label: 'Image',
            admin: { description: 'Cropped to a circle around its centre.' },
          },
          {
            name: 'label',
            type: 'text',
            label: 'Label',
            admin: { description: 'Small capitals above the title, e.g. a category.' },
          },
          {
            name: 'title',
            type: 'text',
            label: 'Title',
          },
          {
            name: 'url',
            type: 'text',
            label: 'Link',
            admin: { description: 'A path such as /posts/my-story or /category/hotels, or a full URL.' },
          },
        ],
      },
    ],
  },
  'Sections',
)

import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'

/** The newest published posts, optionally from one category. The list updates by itself. */
export const LatestPosts: Block = withBlockPresentation(
  {
    slug: 'latestPosts',
    labels: {
      singular: 'Latest posts',
      plural: 'Latest posts',
    },
    admin: {
      custom: {
        description: 'A grid of the newest published posts, optionally from one category, with a "View all" link. Updates by itself.',
      },
    },
    fields: [
      {
        name: 'eyebrow',
        type: 'text',
        label: 'Eyebrow',
        admin: { description: 'Small line above the heading, e.g. "Editor’s picks".' },
      },
      {
        name: 'heading',
        type: 'text',
        label: 'Heading',
      },
      {
        name: 'category',
        type: 'relationship',
        relationTo: 'categories',
        label: 'Only from this category',
        admin: { description: 'Leave empty for the newest posts from every category.' },
      },
      {
        name: 'limit',
        type: 'number',
        label: 'Number of posts',
        defaultValue: 4,
        min: 1,
        max: 12,
      },
      {
        name: 'viewAllLabel',
        type: 'text',
        label: 'Link text',
        defaultValue: 'View all',
      },
      {
        name: 'viewAllUrl',
        type: 'text',
        label: 'Link URL',
        admin: { description: 'Usually the posts page (e.g. /journal) or a category (/category/hotels). Leave empty to hide the link.' },
      },
    ],
  },
  'Sections',
)

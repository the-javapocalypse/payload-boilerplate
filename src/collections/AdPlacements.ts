import type { CollectionConfig } from 'payload'

import { isAdmin } from '../access'
import { validateSlotIndex } from '../ads/validation'
import { creativesField, sourceField } from './adCreativeFields'

export const AD_PAGE_TYPES = ['home', 'post', 'page', 'posts-index', 'category', 'tag', 'author', 'date', 'search'] as const

export const AdPlacements: CollectionConfig = {
  slug: 'ad-placements',
  labels: { singular: 'Ad placement', plural: 'Ad placements' },
  admin: {
    group: 'Ads',
    description: 'Where ads appear automatically. Editors can also add an Ad slot block inside a post or page.',
    useAsTitle: 'title',
    defaultColumns: ['title', 'slotType', 'region', 'enabled', 'order'],
  },
  access: {
    read: () => true,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'enabled', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' } },
    { name: 'slotType', type: 'relationship', relationTo: 'ad-slot-types', required: true },
    sourceField((value, { siblingData }) =>
      value === 'custom' && (siblingData as { region?: string } | undefined)?.region === 'skin'
        ? 'The skin cannot use custom ads. Choose Google Ad Manager.'
        : true,
    ),
    creativesField('placement'),
    {
      name: 'slotIndex',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      validate: validateSlotIndex,
      admin: {
        description:
          'Unique id. The slot DOM id becomes ad-slot-<index>. Letters, numbers, hyphens and underscores only; must not start with "inread" or "b-" (reserved for automatic slots).',
      },
    },
    {
      name: 'region',
      type: 'select',
      required: true,
      defaultValue: 'top',
      options: [
        { label: 'Top (after header)', value: 'top' },
        { label: 'Sidebar', value: 'sidebar' },
        { label: 'After content', value: 'after-content' },
        { label: 'Sticky footer', value: 'sticky-footer' },
        { label: 'Interstitial', value: 'interstitial' },
        { label: 'Skin', value: 'skin' },
      ],
      admin: { description: 'Sidebar shows on posts and archives (category, tag, author, date) only, not on the home page, pages or search.' },
    },
    {
      name: 'pageTypes',
      type: 'select',
      hasMany: true,
      options: [
        { label: 'Home', value: 'home' },
        { label: 'Post', value: 'post' },
        { label: 'Page', value: 'page' },
        { label: 'Posts index', value: 'posts-index' },
        { label: 'Category', value: 'category' },
        { label: 'Tag', value: 'tag' },
        { label: 'Author', value: 'author' },
        { label: 'Date archive', value: 'date' },
        { label: 'Search', value: 'search' },
      ],
    },
    {
      name: 'devices',
      type: 'select',
      defaultValue: 'all',
      options: [
        { label: 'All devices', value: 'all' },
        { label: 'Desktop only', value: 'desktop' },
        { label: 'Mobile only', value: 'mobile' },
      ],
    },
    { name: 'order', type: 'number', defaultValue: 0, admin: { position: 'sidebar' } },
    {
      name: 'categoriesInclude',
      label: 'Only in categories',
      type: 'relationship',
      relationTo: 'categories',
      hasMany: true,
      admin: { description: 'Applies on posts and category archives. Empty means everywhere.' },
    },
    {
      name: 'categoriesExclude',
      label: 'Never in categories',
      type: 'relationship',
      relationTo: 'categories',
      hasMany: true,
    },
    {
      name: 'wrapperStyle',
      type: 'text',
      admin: { description: 'Inline CSS for the wrapper, e.g. margin:15px auto;text-align:center' },
    },
  ],
}

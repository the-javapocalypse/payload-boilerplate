import type { CollectionConfig } from 'payload'

import { isAdminOrEditor } from '../access'
import { DEFAULT_INTERVAL, FEED_INTERVALS, isHttpUrl, MAX_ITEMS_LIMIT } from '../feeds/config'
import { feedRunEndpoint } from '../feeds/endpoints'

const lockedField = { access: { create: () => false, update: () => false } } as const

export const Feeds: CollectionConfig = {
  slug: 'feeds',
  labels: { plural: 'Feeds', singular: 'Feed' },
  admin: {
    group: 'Posts',
    description: 'Import posts automatically from an RSS or Atom feed.',
    useAsTitle: 'title',
    defaultColumns: ['title', 'url', 'enabled', 'fetchInterval', 'lastRun.at', 'lastRun.status'],
    listSearchableFields: ['title', 'url'],
    components: { edit: { beforeDocumentControls: ['/admin/feeds/RunFeedButton#RunFeedButton'] } },
  },
  access: {
    read: isAdminOrEditor,
    create: isAdminOrEditor,
    update: isAdminOrEditor,
    delete: isAdminOrEditor,
  },
  endpoints: [feedRunEndpoint],
  fields: [
    { name: 'title', type: 'text', required: true },
    {
      name: 'url',
      label: 'Feed URL',
      type: 'text',
      required: true,
      validate: (value: unknown) => (isHttpUrl(value) ? true : 'Enter a full http:// or https:// URL.'),
    },
    { name: 'enabled', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' } },
    {
      name: 'targetCollection',
      label: 'Import into',
      type: 'select',
      defaultValue: 'posts',
      options: [{ label: 'Posts', value: 'posts' }],
      required: true,
      admin: { position: 'sidebar' },
    },
    {
      type: 'collapsible',
      label: 'Defaults for imported posts',
      admin: { initCollapsed: false },
      fields: [
        { name: 'defaultAuthor', type: 'relationship', relationTo: 'users' },
        { name: 'defaultCategories', type: 'relationship', relationTo: 'categories', hasMany: true },
        { name: 'defaultTags', type: 'relationship', relationTo: 'tags', hasMany: true },
        {
          name: 'importStatus',
          label: 'Import as',
          type: 'select',
          defaultValue: 'draft',
          required: true,
          options: [
            { label: 'Draft (review first)', value: 'draft' },
            { label: 'Published', value: 'published' },
          ],
        },
        {
          name: 'useItemDate',
          label: 'Use the original publish date',
          type: 'checkbox',
          defaultValue: true,
          admin: { description: 'Off: imported posts get the time of the import.' },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Schedule and limits',
      fields: [
        {
          name: 'fetchInterval',
          label: 'Check for new items',
          type: 'select',
          defaultValue: DEFAULT_INTERVAL,
          required: true,
          options: FEED_INTERVALS.map(({ label, value }) => ({ label, value })),
        },
        {
          name: 'maxItemsPerRun',
          label: 'Max items per run',
          type: 'number',
          defaultValue: 10,
          min: 1,
          max: MAX_ITEMS_LIMIT,
          required: true,
          admin: { description: `The newest items are imported first. 1 to ${MAX_ITEMS_LIMIT}.` },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Content',
      fields: [
        {
          name: 'contentMode',
          type: 'select',
          defaultValue: 'full',
          required: true,
          options: [
            { label: 'Full content (falls back to the summary)', value: 'full' },
            { label: 'Excerpt only, with a "Read the original" link', value: 'excerpt' },
          ],
        },
        {
          name: 'excerptLength',
          label: 'Excerpt length (characters)',
          type: 'number',
          defaultValue: 300,
          min: 50,
          max: 2000,
        },
        {
          name: 'featuredImage',
          type: 'select',
          defaultValue: 'auto',
          required: true,
          options: [
            { label: 'Auto (enclosure, media tags, first image, then the page preview image)', value: 'auto' },
            { label: 'Only enclosure / media tags', value: 'enclosure' },
            { label: 'None', value: 'none' },
          ],
        },
        {
          name: 'dedupeKey',
          label: 'Identify items by',
          type: 'select',
          defaultValue: 'guid',
          required: true,
          options: [
            { label: 'GUID (falls back to the link)', value: 'guid' },
            { label: 'Link', value: 'link' },
          ],
        },
        {
          name: 'appendSourceLink',
          label: 'Add an "Originally published at" line',
          type: 'checkbox',
          defaultValue: false,
        },
        {
          name: 'setCanonical',
          label: 'Point the canonical URL at the original',
          type: 'checkbox',
          defaultValue: false,
          admin: { description: 'Good for SEO when you republish someone else\'s content (tells search engines the original is the source).' },
        },
      ],
    },
    {
      name: 'lastRun',
      type: 'group',
      label: 'Last run',
      ...lockedField,
      admin: { position: 'sidebar', readOnly: true },
      fields: [
        { name: 'at', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
        {
          name: 'status',
          type: 'select',
          options: [
            { label: 'OK', value: 'ok' },
            { label: 'Partial', value: 'partial' },
            { label: 'Error', value: 'error' },
            { label: 'Running', value: 'running' },
          ],
        },
        { name: 'created', type: 'number' },
        { name: 'skipped', type: 'number' },
        { name: 'failed', type: 'number' },
        { name: 'message', type: 'textarea' },
        { name: 'nextRunAt', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
      ],
    },
    { name: 'lockedUntil', type: 'date', ...lockedField, admin: { hidden: true } },
  ],
}

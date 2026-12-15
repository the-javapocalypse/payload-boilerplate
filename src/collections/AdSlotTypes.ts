import type { CollectionConfig, Field } from 'payload'

import { isAdmin } from '../access'
import { validateSlotTypeName } from '../ads/validation'

const sizesField = (name: string, label: string): Field => ({
  name,
  label,
  type: 'array',
  admin: { description: 'Allowed creative sizes. Leave empty for no slot on this device.' },
  fields: [
    { type: 'row', fields: [
      { name: 'width', type: 'number', required: true, min: 1 },
      { name: 'height', type: 'number', required: true, min: 1 },
    ] },
  ],
})

export const AdSlotTypes: CollectionConfig = {
  slug: 'ad-slot-types',
  labels: { singular: 'Ad slot type', plural: 'Ad slot types' },
  admin: {
    group: 'Ads',
    description: 'The ad formats (sizes) a placement or ad block can use. The name is sent to Ad Manager as data-adtype.',
    useAsTitle: 'name',
    defaultColumns: ['name', 'role', 'immediate', 'refreshable', 'updatedAt'],
  },
  access: {
    read: () => true,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  fields: [
    { name: 'name', type: 'text', required: true, unique: true, index: true, validate: validateSlotTypeName, admin: { description: 'e.g. banner970x250. Letters, numbers, hyphens and underscores only.' } },
    {
      name: 'role',
      type: 'select',
      defaultValue: 'standard',
      options: [
        { label: 'Standard', value: 'standard' },
        { label: 'Interstitial', value: 'interstitial' },
        { label: 'Sticky footer', value: 'sticky-footer' },
        { label: 'Skin', value: 'skin' },
        { label: 'In-article', value: 'inread' },
      ],
    },
    sizesField('desktopSizes', 'Desktop sizes'),
    sizesField('mobileSizes', 'Mobile sizes'),
    {
      name: 'immediate',
      type: 'checkbox',
      defaultValue: false,
      admin: { description: 'Load right away instead of lazily.' },
    },
    { name: 'refreshable', type: 'checkbox', defaultValue: false },
    {
      type: 'row',
      fields: [
        { name: 'minWidth', label: 'Reserved width (px)', type: 'number', min: 0 },
        { name: 'minHeight', label: 'Reserved height (px)', type: 'number', min: 0 },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'mobileMinWidth', label: 'Reserved width on mobile (px)', type: 'number', min: 0 },
        { name: 'mobileMinHeight', label: 'Reserved height on mobile (px)', type: 'number', min: 0 },
      ],
    },
  ],
}

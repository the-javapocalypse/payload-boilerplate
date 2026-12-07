import type { CollectionConfig } from 'payload'

import { isAdminOrEditor } from '../access'
import { fillSlugFromName } from '../utilities/taxonomy'

export const Tags: CollectionConfig = {
  slug: 'tags',
  admin: {
    group: 'Posts',
    description: 'Short labels for finer-grained topics than categories.',
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', 'updatedAt'],
  },
  access: {
    read: () => true,
    create: isAdminOrEditor,
    update: isAdminOrEditor,
    delete: isAdminOrEditor,
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: {
        position: 'sidebar',
      },
      hooks: {
        beforeValidate: [fillSlugFromName('tags')],
      },
    },
    {
      name: 'description',
      type: 'textarea',
    },
  ],
}

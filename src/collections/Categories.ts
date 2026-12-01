import type { CollectionConfig } from 'payload'

import { isAdminOrEditor } from '../access'
import { fillSlugFromName, validateCategoryParent } from '../utilities/taxonomy'

export const Categories: CollectionConfig = {
  slug: 'categories',
  admin: {
    group: 'Posts',
    description: 'Group posts by topic. Categories can be nested.',
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', 'parent', 'updatedAt'],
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
        beforeValidate: [fillSlugFromName('categories')],
      },
    },
    {
      name: 'parent',
      type: 'relationship',
      relationTo: 'categories',
      validate: validateCategoryParent,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'description',
      type: 'textarea',
    },
  ],
}

import type { CollectionConfig } from 'payload'

import { patternBlocks } from '../blocks'
import { isAdminOrEditor, isLoggedIn, publishedOrLoggedIn } from '../access'

/**
 * Synced patterns (WordPress "synced patterns" / reusable blocks). Admin/editor manage them; any
 * logged-in user can insert one into a post or page. The layout cannot contain another synced
 * pattern, so there is no recursion.
 */
export const ReusableBlocks: CollectionConfig = {
  slug: 'reusable-blocks',
  labels: { plural: 'Synced patterns', singular: 'Synced pattern' },
  admin: {
    group: 'Posts',
    useAsTitle: 'title',
    defaultColumns: ['title', '_status', 'updatedAt'],
    description: 'Blocks you design once and insert into many posts and pages. Editing one updates them all.',
  },
  access: {
    read: publishedOrLoggedIn,
    create: isAdminOrEditor,
    update: isAdminOrEditor,
    delete: isAdminOrEditor,
    readVersions: isLoggedIn,
  },
  versions: { drafts: true },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'layout', label: 'Body', type: 'blocks', blocks: patternBlocks },
  ],
}

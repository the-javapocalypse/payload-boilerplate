import type { CollectionConfig, FieldHook, PayloadRequest, Where } from 'payload'

import { postBlocks } from '../blocks'
import {
  canEditPost,
  enforceCanPublish,
  isAdminOrEditorField,
  isLoggedIn,
  hideFromAnonymousWhenPasswordProtected,
  postPasswordRead,
  postsReadAccess,
} from '../access'
import { generatePreviewPath } from '../utilities/generatePreviewPath'
import { slugify } from '../utilities/slugify'
import { redirectOnPathChange } from '../utilities/slugRedirects'
import { imageOnly } from '../utilities/mediaFilters'

async function slugTaken(
  req: PayloadRequest,
  slug: string,
  currentId: number | string | undefined,
): Promise<boolean> {
  const where: Where = {
    and: [
      { slug: { equals: slug } },
      ...(currentId == null ? [] : [{ id: { not_equals: currentId } }]),
    ],
  }
  const query = {
    collection: 'posts' as const,
    depth: 0,
    limit: 1,
    overrideAccess: true,
    // A trashed post still holds its slug (unique index), as in WordPress.
    trash: true,
    where,
  }
  const [published, drafts] = await Promise.all([
    req.payload.find(query),
    req.payload.find({ ...query, draft: true }),
  ])

  return published.docs.length > 0 || drafts.docs.length > 0
}

const fillEmptySlug: FieldHook = async ({ data, originalDoc, req, siblingData, value }) => {
  const incoming = typeof value === 'string' ? value.trim() : ''
  if (incoming) return value

  const stored = typeof originalDoc?.slug === 'string' ? originalDoc.slug.trim() : ''
  if (stored) return originalDoc?.slug

  const rawTitle = siblingData?.title ?? data?.title
  const title = typeof rawTitle === 'string' ? rawTitle : ''
  const base = slugify(title)
  if (!base) return null

  const currentId = originalDoc?.id ?? data?.id

  for (let attempt = 1; attempt < 100; attempt += 1) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`
    if (!(await slugTaken(req, candidate, currentId))) return candidate
  }

  return null
}

function previewPathFor(doc: { id?: unknown; slug?: unknown } | null | undefined): string {
  const slug = typeof doc?.slug === 'string' ? doc.slug : null
  const id = typeof doc?.id === 'number' || typeof doc?.id === 'string' ? doc.id : null
  return generatePreviewPath(slug, id)
}

export const Posts: CollectionConfig = {
  slug: 'posts',
  trash: true,
  labels: { plural: 'All Posts', singular: 'Post' },
  admin: {
    group: 'Posts',
    description: 'Write and manage the posts on your site. Drafts stay private until published.',
    listSearchableFields: ['title', 'slug', 'excerpt'],
    useAsTitle: 'title',
    defaultColumns: ['title', 'author', 'categories', 'tags', '_status', 'publishedAt'],
    components: {
      edit: { beforeDocumentControls: ['/admin/preview/LivePreviewAlwaysOn#LivePreviewAlwaysOn'] },
    },
    livePreview: {
      url: ({ data }) => previewPathFor(data),
      openByDefault: true,
    },
    preview: (data) => previewPathFor(data),
  },
  access: {
    read: postsReadAccess,
    create: isLoggedIn,
    update: canEditPost,
    delete: canEditPost,
  },
  hooks: {
    afterChange: [redirectOnPathChange('posts')],
    beforeChange: [enforceCanPublish('post')],
    // Permanently deleting a post removes its comments first (comments.post is NOT NULL); trashing keeps them.
    beforeDelete: [
      async ({ id, req }) => {
        await req.payload.delete({
          collection: 'comments',
          overrideAccess: true,
          req,
          where: { post: { equals: id } },
        })
      },
    ],
  },
  // Dedupe lookups from the feed importer: feedSource.feed + feedSource.guid.
  indexes: [{ fields: ['feedSource.feed', 'feedSource.guid'] }],
  versions: {
    drafts: {
      autosave: {
        interval: 100,
      },
      schedulePublish: true,
    },
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    {
      name: 'excerpt',
      label: 'Standfirst',
      type: 'textarea',
    },
    {
      name: 'layout',
      label: 'Body',
      type: 'blocks',
      blocks: postBlocks,
      access: { read: hideFromAnonymousWhenPasswordProtected },
    },
    {
      name: 'content',
      type: 'richText',
      access: { read: hideFromAnonymousWhenPasswordProtected },
      admin: {
        hidden: true,
      },
    },
    {
      name: 'hero',
      label: 'Hero image',
      type: 'upload',
      relationTo: 'media',
      filterOptions: imageOnly,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'author',
      type: 'relationship',
      relationTo: 'users',
      defaultValue: ({ user }: { user?: { id?: number | string } | null }) => user?.id,
      access: {
        update: isAdminOrEditorField,
      },
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'sticky',
      index: true,
      type: 'checkbox',
      defaultValue: false,
      admin: {
        position: 'sidebar',
        description: 'Stick to the top of the blog',
      },
    },
    {
      name: 'allowComments',
      label: 'Allow comments',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        position: 'sidebar',
        description: 'Visitors can comment (also requires comments enabled in Site settings > Discussion).',
      },
    },
    {
      name: 'visibility',
      index: true,
      type: 'select',
      defaultValue: 'public',
      options: [
        { label: 'Public', value: 'public' },
        { label: 'Private (logged-in users only)', value: 'private' },
        { label: 'Password protected', value: 'password' },
      ],
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'password',
      type: 'text',
      access: {
        read: postPasswordRead,
      },
      admin: {
        position: 'sidebar',
        condition: (data) => data?.visibility === 'password',
        description: 'Visitors must enter this to read the post.',
      },
    },
    {
      name: 'publishedAt',
      index: true,
      type: 'date',
      admin: {
        position: 'sidebar',
        date: {
          pickerAppearance: 'dayOnly',
        },
      },
    },
    {
      name: 'categories',
      type: 'relationship',
      relationTo: 'categories',
      hasMany: true,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'tags',
      type: 'relationship',
      relationTo: 'tags',
      hasMany: true,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'feedSource',
      label: 'Imported from a feed',
      type: 'group',
      // Written by the feed importer only (it uses overrideAccess); never editable through the API.
      access: { create: () => false, update: () => false },
      admin: {
        position: 'sidebar',
        readOnly: true,
        condition: (data) => Boolean(data?.feedSource?.feed),
      },
      fields: [
        { name: 'feed', type: 'relationship', relationTo: 'feeds' },
        { name: 'guid', type: 'text', index: true },
        { name: 'sourceUrl', label: 'Original URL', type: 'text' },
        { name: 'canonical', label: 'Canonical URL is the original', type: 'checkbox', defaultValue: false },
      ],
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
        beforeValidate: [fillEmptySlug],
      },
    },
  ],
}

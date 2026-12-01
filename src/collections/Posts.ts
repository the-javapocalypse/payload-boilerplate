import type { Access, CollectionBeforeChangeHook, CollectionConfig, FieldHook, PayloadRequest, Where } from 'payload'
import { APIError } from 'payload'

import { postBlocks } from '../blocks'
import { canEditPost, canPublish, isAdminOrEditorField, isLoggedIn } from '../access'
import { generatePreviewPath } from '../utilities/generatePreviewPath'
import { slugify } from '../utilities/slugify'

const publishedOrLoggedIn: Access = ({ req: { user } }) => {
  if (user) return true

  return {
    _status: {
      equals: 'published',
    },
  }
}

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

const enforceCanPublish: CollectionBeforeChangeHook = ({ data, req }) => {
  if (req.user && data?._status === 'published' && !canPublish(req.user)) {
    throw new APIError('Contributors can save drafts but cannot publish. Ask an author or editor to publish this post.', 403)
  }
  return data
}

export const Posts: CollectionConfig = {
  slug: 'posts',
  admin: {
    group: 'Posts',
    useAsTitle: 'title',
    defaultColumns: ['title', 'categories', 'author', '_status', 'publishedAt'],
    livePreview: {
      url: ({ data }) => previewPathFor(data),
      openByDefault: true,
    },
    preview: (data) => previewPathFor(data),
  },
  access: {
    read: publishedOrLoggedIn,
    create: isLoggedIn,
    update: canEditPost,
    delete: canEditPost,
  },
  hooks: {
    beforeChange: [enforceCanPublish],
  },
  versions: {
    drafts: {
      autosave: {
        interval: 100,
      },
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
    },
    {
      name: 'content',
      type: 'richText',
      admin: {
        hidden: true,
      },
    },
    {
      name: 'hero',
      label: 'Hero image',
      type: 'upload',
      relationTo: 'media',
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
      name: 'publishedAt',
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

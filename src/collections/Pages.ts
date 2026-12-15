import { createBreadcrumbsField, createParentField } from '@payloadcms/plugin-nested-docs'
import type { CollectionConfig, TextFieldSingleValidation } from 'payload'
import { text } from 'payload/shared'

import { pageBlocks } from '../blocks'
import {
  canEditPost,
  enforceCanPublish,
  isAdminOrEditorField,
  isLoggedIn,
  publishedOrLoggedIn,
} from '../access'
import { manifests } from '../themes/registry.manifests.generated'
import { pageTemplateOptions } from '../themes/manifests'
import { generatePagePreviewPath } from '../utilities/generatePreviewPath'
import { redirectOnPathChange } from '../utilities/slugRedirects'
import { fillSlugFromTitle, pagePathFromDoc, pageSlugProblem } from '../utilities/pages'
import { imageOnly } from '../utilities/mediaFilters'

function previewPathFor(doc: { id?: unknown } | null | undefined): string {
  const id = typeof doc?.id === 'number' || typeof doc?.id === 'string' ? doc.id : null
  return generatePagePreviewPath(pagePathFromDoc(doc as Parameters<typeof pagePathFromDoc>[0]), id)
}

// Union of the page templates of every installed theme (generated registry). A page whose template
// the active theme lacks renders with `default`.
export const pageTemplates = pageTemplateOptions(manifests)

export const Pages: CollectionConfig = {
  slug: 'pages',
  trash: true,
  labels: { plural: 'All Pages', singular: 'Page' },
  admin: {
    group: 'Pages',
    description: 'Static pages such as About or Contact. Nest a page under a parent to build its URL path.',
    listSearchableFields: ['title', 'slug'],
    useAsTitle: 'title',
    defaultColumns: ['title', 'author', 'slug', 'parent', '_status', 'updatedAt'],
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
    read: publishedOrLoggedIn,
    create: isLoggedIn,
    update: canEditPost,
    delete: canEditPost,
  },
  hooks: {
    afterChange: [redirectOnPathChange('pages')],
    beforeChange: [enforceCanPublish('page')],
  },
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
      name: 'layout',
      label: 'Body',
      type: 'blocks',
      blocks: pageBlocks,
    },
    {
      name: 'template',
      type: 'select',
      defaultValue: 'default',
      options: pageTemplates,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'menuOrder',
      label: 'Order',
      type: 'number',
      defaultValue: 0,
      admin: {
        position: 'sidebar',
        description: 'Lower numbers come first in page lists.',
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
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: {
        position: 'sidebar',
      },
      hooks: {
        beforeValidate: [fillSlugFromTitle('pages')],
      },
      validate: ((value, options) => {
        const base = text(value, options)
        if (base !== true) return base
        const siblingData = (options.siblingData ?? {}) as { parent?: unknown }
        return (
          pageSlugProblem(typeof value === 'string' ? value : '', Boolean(siblingData.parent)) ??
          true
        )
      }) satisfies TextFieldSingleValidation,
    },
    // Added here (rather than left to the plugin) only so they can be given sidebar/hidden admin options.
    createParentField('pages', { admin: { position: 'sidebar' } }),
    createBreadcrumbsField('pages', { admin: { hidden: true, readOnly: true } }),
  ],
}

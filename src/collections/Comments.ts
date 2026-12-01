import type { CollectionBeforeChangeHook, CollectionConfig, PayloadRequest } from 'payload'

import {
  commentsModerateAccess,
  commentsReadAccess,
  isAdminOrEditorField,
  isAdminOrEditorUser,
  isLoggedIn,
  isLoggedInField,
} from '../access'
import { commentSettings, MAX_BODY_LENGTH } from '../utilities/comments'

/**
 * Direct (REST/admin) creates are for logged-in users only. They cannot choose their own status
 * or forge the spam-tracking fields: status comes from the Discussion settings unless an
 * admin/editor sets it. Public submissions go through `submitComment`, which uses overrideAccess.
 */
const statusFromSettings = async (req: PayloadRequest): Promise<'approved' | 'pending'> => {
  const settings = commentSettings(await req.payload.findGlobal({ slug: 'site-settings', depth: 0 }))
  return settings.requireApproval ? 'pending' : 'approved'
}

const applyCreateDefaults: CollectionBeforeChangeHook = async ({ data, operation, req }) => {
  if (operation !== 'create') return data
  const next = { ...data }
  // No user: a trusted local call (seed, submitComment) that sets status itself.
  // Admin/editor: may choose. Anyone else logged in gets the site default, whatever they sent.
  if (req.user && !isAdminOrEditorUser(req.user)) next.status = await statusFromSettings(req)
  if (req.user && !next.user) next.user = req.user.id
  return next
}

export const Comments: CollectionConfig = {
  slug: 'comments',
  labels: { plural: 'Comments', singular: 'Comment' },
  admin: {
    defaultColumns: ['authorName', 'body', 'post', 'status', 'createdAt'],
    description:
      'Pending: waiting for a moderator, hidden from the site. Approved: visible on the post. Spam: hidden, kept for reference. Trash: hidden, ready to delete. Filter the list by status and use bulk edit to approve or mark several at once.',
    group: 'Comments',
    listSearchableFields: ['authorName', 'authorEmail', 'body'],
    useAsTitle: 'authorName',
  },
  access: {
    create: isLoggedIn,
    delete: commentsModerateAccess,
    read: commentsReadAccess,
    update: commentsModerateAccess,
  },
  hooks: { beforeChange: [applyCreateDefaults] },
  fields: [
    {
      name: 'post',
      type: 'relationship',
      relationTo: 'posts',
      required: true,
      index: true,
    },
    {
      name: 'parent',
      type: 'relationship',
      relationTo: 'comments',
      admin: { description: 'The comment this one replies to.' },
    },
    { name: 'authorName', label: 'Name', type: 'text', required: true, maxLength: 120 },
    {
      name: 'authorEmail',
      label: 'Email',
      type: 'email',
      access: { read: isLoggedInField },
      admin: { description: 'Never shown publicly.' },
    },
    { name: 'authorUrl', label: 'Website', type: 'text', maxLength: 300 },
    { name: 'body', label: 'Comment', type: 'textarea', required: true, maxLength: MAX_BODY_LENGTH },
    {
      name: 'status',
      type: 'select',
      defaultValue: ({ req }: { req: PayloadRequest }) => statusFromSettings(req),
      required: true,
      index: true,
      options: [
        { label: 'Pending', value: 'pending' },
        { label: 'Approved', value: 'approved' },
        { label: 'Spam', value: 'spam' },
        { label: 'Trash', value: 'trash' },
      ],
      access: { create: isAdminOrEditorField, update: isLoggedInField },
      admin: { position: 'sidebar' },
    },
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      access: { create: () => false, read: isLoggedInField, update: () => false },
      admin: { position: 'sidebar', readOnly: true, description: 'Set when a logged-in user commented.' },
    },
    {
      name: 'ipHash',
      label: 'IP hash',
      type: 'text',
      index: true,
      access: { create: () => false, read: isLoggedInField, update: () => false },
      admin: { position: 'sidebar', readOnly: true, description: 'Salted SHA-256. The address itself is never stored.' },
    },
    {
      name: 'userAgent',
      type: 'text',
      access: { create: () => false, read: isLoggedInField, update: () => false },
      admin: { position: 'sidebar', readOnly: true },
    },
  ],
}

import type { CollectionBeforeChangeHook, CollectionConfig, FieldHook } from 'payload'

import { generateResetEmailHTML, generateResetEmailSubject } from '../email/resetPassword'
import { adminOrSelf, isAdmin, isAdminField, isLoggedInField } from '../access'
import { slugify } from '../utilities/slugify'
import { imageOnly } from '../utilities/mediaFilters'

const emailLocalPart = (email: unknown): string =>
  typeof email === 'string' ? email.split('@')[0] || '' : ''

const fillDisplayName: FieldHook = ({ data, originalDoc, value }) => {
  const incoming = typeof value === 'string' ? value.trim() : ''
  if (incoming) return incoming
  // Public name: never expose the full email address.
  return emailLocalPart(data?.email ?? originalDoc?.email) || value
}

const fillSlug: FieldHook = async ({ data, originalDoc, req, value }) => {
  const incoming = typeof value === 'string' ? slugify(value) : ''
  if (incoming) return incoming

  const stored = typeof originalDoc?.slug === 'string' ? originalDoc.slug.trim() : ''
  if (stored) return stored

  const base =
    slugify(String(data?.displayName ?? originalDoc?.displayName ?? '')) ||
    slugify(emailLocalPart(data?.email ?? originalDoc?.email))
  if (!base) return null

  const currentId = originalDoc?.id ?? data?.id
  for (let attempt = 1; attempt < 100; attempt += 1) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`
    const clash = await req.payload.find({
      collection: 'users',
      depth: 0,
      limit: 1,
      overrideAccess: true,
      where: {
        and: [
          { slug: { equals: candidate } },
          ...(currentId == null ? [] : [{ id: { not_equals: currentId } }]),
        ],
      },
    })
    if (clash.docs.length === 0) return candidate
  }
  return null
}

/** The very first user of a fresh install becomes the administrator. */
const firstUserIsAdmin: CollectionBeforeChangeHook = async ({ data, operation, req }) => {
  if (operation !== 'create') return data
  const { totalDocs } = await req.payload.count({ collection: 'users', overrideAccess: true })
  if (totalDocs === 0) return { ...data, role: 'administrator' }
  return data
}

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    group: 'Users',
    description: 'People who can sign in. Their role decides what they can write, publish and moderate.',
    useAsTitle: 'displayName',
    defaultColumns: ['displayName', 'email', 'role'],
  },
  auth: {
    // Session cookie: HTTPS-only in production, never sent on cross-site subrequests.
    cookies: { sameSite: 'Lax', secure: process.env.NODE_ENV === 'production' },
    forgotPassword: {
      expiration: 3_600_000,
      generateEmailHTML: generateResetEmailHTML,
      generateEmailSubject: generateResetEmailSubject,
    },
  },
  access: {
    // Public read so author archives work; private fields are hidden by field-level access.
    read: () => true,
    create: isAdmin,
    update: adminOrSelf,
    delete: isAdmin,
  },
  hooks: {
    beforeChange: [firstUserIsAdmin],
  },
  fields: [
    {
      // Re-declared so its read access can be restricted (WordPress hides emails from visitors).
      name: 'email',
      type: 'email',
      required: true,
      unique: true,
      access: { read: isLoggedInField },
    },
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'contributor',
      saveToJWT: true,
      options: [
        { label: 'Administrator', value: 'administrator' },
        { label: 'Editor', value: 'editor' },
        { label: 'Author', value: 'author' },
        { label: 'Contributor', value: 'contributor' },
      ],
      access: {
        create: isAdminField,
        read: isLoggedInField,
        update: isAdminField,
      },
      admin: { position: 'sidebar' },
    },
    {
      name: 'displayName',
      type: 'text',
      hooks: { beforeValidate: [fillDisplayName] },
    },
    {
      name: 'slug',
      type: 'text',
      unique: true,
      index: true,
      admin: { position: 'sidebar' },
      hooks: { beforeValidate: [fillSlug] },
    },
    { name: 'bio', type: 'textarea' },
    { name: 'avatar', type: 'upload', relationTo: 'media', filterOptions: imageOnly },
  ],
}

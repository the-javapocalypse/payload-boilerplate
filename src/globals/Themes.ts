import type { GlobalConfig } from 'payload'

import { isAdmin, isAdminField } from '../access'
import { manifests } from '../themes/registry.manifests.generated'
import { themeOptions } from '../themes/manifests'

export const DEFAULT_ACTIVE_THEME = 'twentyfive'

/**
 * Which installed theme renders the public site. Options come from the generated theme registry
 * (`npm run themes:sync`), so adding a theme folder needs no schema change: `activeTheme` is a
 * plain text column and `themeOptions` is JSON keyed by theme slug.
 */
export const Themes: GlobalConfig = {
  slug: 'themes',
  label: 'Themes',
  access: {
    read: () => true,
    update: isAdmin,
  },
  admin: {
    group: 'Appearance',
    description: 'Pick and preview themes under Appearance > Themes (/admin/themes).',
    components: {
      views: {
        // Opening this global from the sidebar lands on the theme picker.
        edit: { default: { Component: '/admin/themes/ThemesRedirect#ThemesRedirect' } },
      },
    },
  },
  fields: [
    {
      name: 'activeTheme',
      label: 'Active theme',
      type: 'select',
      defaultValue: DEFAULT_ACTIVE_THEME,
      options: themeOptions(manifests),
      required: true,
    },
    {
      name: 'themeOptions',
      label: 'Theme options',
      type: 'json',
      defaultValue: {},
      // The public API exposes the active theme only; options are for admins.
      access: { read: isAdminField, update: isAdminField },
      admin: { hidden: true },
    },
  ],
}

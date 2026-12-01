import type { GlobalConfig } from 'payload'

import { generateHomePreviewPath } from '../utilities/generatePreviewPath'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Site settings',
  access: {
    read: () => true,
  },
  admin: {
    group: 'Site',
    livePreview: {
      url: () => generateHomePreviewPath(),
    },
    preview: () => generateHomePreviewPath(),
  },
  fields: [
    {
      name: 'siteTitle',
      label: 'Site title',
      type: 'text',
      required: true,
      defaultValue: 'Out Of Office',
    },
    {
      name: 'tagline',
      label: 'Tagline',
      type: 'text',
      defaultValue: 'Notes from working somewhere else.',
    },
    {
      name: 'logo',
      label: 'Logo',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'footerText',
      label: 'Footer text',
      type: 'textarea',
      defaultValue: '© Out Of Office',
    },
    {
      name: 'showAdminLink',
      label: 'Show admin link',
      type: 'checkbox',
      defaultValue: true,
    },
    {
      name: 'showTaglineInHeader',
      label: 'Show tagline in header',
      type: 'checkbox',
      defaultValue: false,
    },
  ],
}

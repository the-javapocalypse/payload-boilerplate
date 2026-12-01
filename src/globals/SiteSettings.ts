import type { GlobalConfig } from 'payload'

import { generateHomePreviewPath } from '../utilities/generatePreviewPath'
import { siteConfig } from '../site.config'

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
      type: 'tabs',
      tabs: [
        {
          label: 'General',
          fields: [
            {
              name: 'siteTitle',
              label: 'Site title',
              type: 'text',
              required: true,
              defaultValue: siteConfig.name,
            },
            {
              name: 'tagline',
              label: 'Tagline',
              type: 'text',
              defaultValue: siteConfig.tagline,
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
              defaultValue: siteConfig.footerText,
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
            {
              name: 'siteIcon',
              label: 'Site icon (favicon)',
              type: 'upload',
              relationTo: 'media',
            },
            {
              name: 'timezone',
              label: 'Timezone',
              type: 'text',
              defaultValue: 'UTC',
              admin: {
                description:
                  'IANA name, e.g. UTC, Europe/London, Asia/Tokyo. Used to display dates.',
              },
            },
            {
              name: 'dateFormat',
              label: 'Date format',
              type: 'select',
              defaultValue: 'long',
              options: [
                { label: '1 December 2026', value: 'long' },
                { label: '1 Dec 2026', value: 'medium' },
                { label: '01/12/2026', value: 'short' },
                { label: '2026-12-01', value: 'iso' },
              ],
            },
            {
              name: 'language',
              label: 'Site language',
              type: 'text',
              defaultValue: siteConfig.locale,
              admin: {
                description:
                  'BCP 47 tag, e.g. en-GB or fr-FR. Used for date formatting and the html lang attribute.',
              },
            },
          ],
        },
        {
          label: 'Reading',
          fields: [
            {
              name: 'homepageDisplays',
              label: 'Your homepage displays',
              type: 'radio',
              defaultValue: 'latestPosts',
              options: [
                { label: 'Your latest posts', value: 'latestPosts' },
                { label: 'A static page', value: 'staticPage' },
              ],
            },
            {
              name: 'homepage',
              label: 'Homepage',
              type: 'relationship',
              relationTo: 'pages',
              admin: {
                condition: (data) => data?.homepageDisplays === 'staticPage',
              },
            },
            {
              name: 'postsPage',
              label: 'Posts page',
              type: 'relationship',
              relationTo: 'pages',
              admin: {
                condition: (data) => data?.homepageDisplays === 'staticPage',
                description: "The list of posts is shown at this page's address.",
              },
            },
            {
              name: 'postsPerPage',
              label: 'Posts per page',
              type: 'number',
              defaultValue: 10,
              min: 1,
              max: 100,
            },
          ],
        },
      ],
    },
  ],
}

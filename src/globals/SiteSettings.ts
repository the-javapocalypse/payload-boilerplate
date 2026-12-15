import type { GlobalConfig } from 'payload'

import { generateHomePreviewPath } from '../utilities/generatePreviewPath'
import { isAdmin, isAdminOrEditorField } from '../access'
import { siteConfig } from '../site.config'
import { imageOnly } from '../utilities/mediaFilters'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Site settings',
  access: {
    read: () => true,
    update: isAdmin,
  },
  admin: {
    group: 'Site',
    components: {
      elements: { beforeDocumentControls: ['/admin/preview/LivePreviewAlwaysOn#LivePreviewAlwaysOn'] },
    },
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
              filterOptions: imageOnly,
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
              filterOptions: imageOnly,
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
            {
              name: 'discourageSearchEngines',
              label: 'Discourage search engines from indexing this site',
              type: 'checkbox',
              defaultValue: false,
              admin: {
                description:
                  'Adds noindex to every page and makes robots.txt disallow everything. It is up to search engines to honour this.',
              },
            },
          ],
        },
        {
          label: 'Discussion',
          fields: [
            {
              name: 'commentsEnabled',
              label: 'Allow comments on new posts',
              type: 'checkbox',
              defaultValue: true,
              admin: { description: 'Master switch. Turning it off hides the comment form and list everywhere.' },
            },
            {
              name: 'commentsRequireApproval',
              label: 'Comments must be approved by a moderator',
              type: 'checkbox',
              defaultValue: true,
              admin: { description: 'On: new comments wait as Pending. Off: they appear at once unless a keyword rule flags them.' },
            },
            {
              name: 'commentsRequireNameEmail',
              label: 'Require name and email',
              type: 'checkbox',
              defaultValue: true,
            },
            {
              name: 'commentsCloseAfterDays',
              label: 'Close comments after (days)',
              type: 'number',
              defaultValue: 0,
              min: 0,
              admin: { description: '0 keeps comments open forever. Counted from the post publish date.' },
            },
            {
              name: 'commentsThreadDepth',
              label: 'Thread depth',
              type: 'number',
              defaultValue: 3,
              min: 1,
              max: 10,
              admin: { description: 'How many levels of replies are allowed (1 = no replies).' },
            },
            {
              name: 'commentModerationKeywords',
              access: { read: isAdminOrEditorField },
              label: 'Moderation keywords',
              type: 'textarea',
              admin: {
                description: 'One per line. A comment containing any of these (in text, name, email or website) is held as Pending.',
              },
            },
            {
              name: 'commentBlocklistKeywords',
              access: { read: isAdminOrEditorField },
              label: 'Blocklist keywords',
              type: 'textarea',
              admin: { description: 'One per line. A comment containing any of these is marked as Spam.' },
            },
          ],
        },
      ],
    },
  ],
}

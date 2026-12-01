import { defineThemeManifest } from '../contract'

/** The minimal parent of every theme: complete markup, almost no styling. */
export default defineThemeManifest({
  description: 'Minimal, unopinionated markup and styling. The parent every theme falls back to.',
  name: 'Base',
  pageTemplates: {
    default: { label: 'Default' },
    'full-width': { label: 'Full width' },
    landing: { label: 'Landing (full width, no title)' },
  },
  screenshot: '/themes/base/screenshot.png',
  slug: 'base',
  supports: { comments: true, menus: ['header', 'footer'], sidebar: false },
  version: '1.0.0',
})

import { defineThemeManifest } from '../contract'

export default defineThemeManifest({
  description: 'A 645px reading column in the style of Twenty Twenty-Five.',
  name: 'Twenty Twenty-Five',
  parent: 'base',
  screenshot: '/themes/twentyfive/screenshot.png',
  slug: 'twentyfive',
  supports: { comments: true, menus: ['header', 'footer'], sidebar: false },
  version: '1.0.0',
})

import { defineTheme } from '../contract'

/**
 * Twenty Twenty-Five style: a 645px reading column with the Out Of Office look. It reuses the
 * base markup (templates, blocks, layout) and adds its look through `styles.css`.
 */
export default defineTheme({
  description: 'A 645px reading column in the style of Twenty Twenty-Five.',
  name: 'Twenty Twenty-Five',
  parent: 'base',
  screenshot: '/themes/twentyfive/screenshot.png',
  slug: 'twentyfive',
  supports: { comments: true, menus: ['header', 'footer'], sidebar: false },
  templates: {},
  version: '1.0.0',
})

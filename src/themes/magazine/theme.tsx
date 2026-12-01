import { defineTheme } from '../contract'
import { magazineBlocks } from './blocks'
import { Layout } from './Layout'
import { Home } from './templates/Home'
import { WidePage } from './templates/Page'
import { Single } from './templates/Single'

/**
 * Magazine: an editorial theme. Centred masthead, a featured lead story over a card grid, a wide
 * single-post layout with a full-bleed hero. Everything it does not override (search, archive, 404,
 * the other page templates, most blocks) falls back to `base`.
 */
export default defineTheme({
  appearanceDefaults: {
    themeConfiguration: {
      componentStyles: { footerStyle: 'standard', navbarStyle: 'minimal' },
      typography: {
        bodyFont: 'Inter',
        headingFont: 'Playfair Display',
        headingWeight: '700',
        letterSpacing: 'tight',
      },
    },
  },
  blocks: { pullQuote: magazineBlocks.pullQuote },
  description: 'An editorial look: centred masthead, a featured story over a card grid, wide articles.',
  Layout,
  name: 'Magazine',
  parent: 'base',
  screenshot: '/themes/magazine/screenshot.png',
  slug: 'magazine',
  supports: { comments: false, menus: ['header', 'footer'], sidebar: false },
  templates: {
    home: Home,
    pageTemplates: {
      wide: { component: WidePage, label: 'Wide (magazine feature)' },
    },
    single: Single,
  },
  version: '1.0.0',
})

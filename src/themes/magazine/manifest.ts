import { defineThemeManifest } from '../contract'

/**
 * Magazine: an editorial theme. Centred masthead, a featured lead story over a card grid, a wide
 * single-post layout with a full-bleed hero. Everything it does not override (404,
 * the other page templates, most blocks) falls back to `base`.
 */
export default defineThemeManifest({
  appearanceDefaults: {
    themeConfiguration: {
      borderRadius: 'none',
      componentStyles: {
        buttonVariant: 'filled',
        cardHoverEffect: 'none',
        cardStyle: 'flat',
        footerStyle: 'standard',
        imageStyle: 'default',
        linkStyle: 'underline',
        navbarStyle: 'minimal',
      },
      visualEffects: { effectStyle: 'flat' },
      typography: {
        bodyFont: 'Inter',
        headingFont: 'Playfair Display',
        headingWeight: '700',
        letterSpacing: 'tight',
      },
    },
  },
  description: 'An editorial look: centred masthead, a featured story over a card grid, wide articles.',
  name: 'Magazine',
  pageTemplates: { wide: { label: 'Wide (magazine feature)' } },
  parent: 'base',
  screenshot: '/themes/magazine/screenshot.png',
  slug: 'magazine',
  supports: { comments: true, menus: ['header', 'footer'], search: true, sidebar: false },
  version: '1.0.0',
})

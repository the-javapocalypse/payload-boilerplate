import { defineThemeManifest } from '../contract'

export default defineThemeManifest({
  // The values that reproduce the theme's own look (flat rows, filled buttons, plain images); every
  // other Customize option is honoured by styles.css as well.
  appearanceDefaults: {
    themeConfiguration: {
      componentStyles: {
        buttonSize: 'medium',
        buttonVariant: 'filled',
        cardHoverEffect: 'none',
        cardStyle: 'flat',
        footerStyle: 'standard',
        imageStyle: 'default',
        linkStyle: 'underline',
        navbarStyle: 'solid',
      },
      spacing: 'medium',
      visualEffects: { effectStyle: 'flat' },
    },
  },
  description: 'A 645px reading column in the style of Twenty Twenty-Five.',
  name: 'Twenty Twenty-Five',
  parent: 'base',
  screenshot: '/themes/twentyfive/screenshot.png',
  slug: 'twentyfive',
  supports: { comments: true, menus: ['header', 'footer'], sidebar: false },
  version: '1.0.0',
})

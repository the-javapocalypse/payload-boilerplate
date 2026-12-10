import { defineThemeManifest } from '../contract'

/**
 * OOO: the Out of Office look. Black and white, italic display headings, a full-bleed lead
 * photograph, a portrait filmstrip, and a dark footer. Playfair Display stands in for
 * Concrette XL Trial, which is a trial cut and is not in the Appearance font list.
 */
export default defineThemeManifest({
  appearanceDefaults: {
    themeConfiguration: {
      animationLevel: 'reduced',
      borderRadius: 'small',
      componentStyles: {
        buttonSize: 'small',
        buttonVariant: 'outlined',
        cardHoverEffect: 'none',
        cardStyle: 'flat',
        enableScrollReveal: false,
        footerStyle: 'dark',
        imageStyle: 'default',
        linkStyle: 'none',
        navbarStyle: 'minimal',
      },
      lightMode: {
        accent: '#0071DC',
        accentForeground: '#FFFFFF',
        background: '#FFFFFF',
        foreground: '#111111',
        primary: '#111111',
        primaryForeground: '#FFFFFF',
      },
      spacing: 'comfortable',
      typography: {
        baseFontSize: '18',
        bodyFont: 'Manrope',
        headingFont: 'Playfair Display',
        headingWeight: '800',
        letterSpacing: 'preset',
        lineHeight: '1.4',
      },
      visualEffects: {
        borderStyle: 'none',
        effectStyle: 'flat',
        shadowIntensity: 'none',
      },
    },
  },
  description:
    'Out of Office: italic display type, full-bleed photography, a cover filmstrip, and a dark footer.',
  name: 'OOO',
  pageTemplates: { wide: { label: 'Wide (Out of Office)' } },
  parent: 'base',
  screenshot: '/themes/ooo/screenshot.png',
  slug: 'ooo',
  supports: { comments: true, menus: ['header', 'footer'], search: true, sidebar: false },
  version: '1.0.0',
})

import { defineThemeManifest } from '../contract'

/**
 * OOO: a luxury travel-magazine look. Ivory and ink, a high-contrast serif for display and a clean
 * sans for everything you read, hairline rules, full-bleed photography and restrained motion. The
 * masthead (the OOO wordmark, used when no logo is uploaded) sits over a cinematic hero and turns
 * solid on scroll. Colours and fonts stay Appearance values; these are only recommendations.
 */
export default defineThemeManifest({
  appearanceDefaults: {
    themeConfiguration: {
      animationLevel: 'medium',
      borderRadius: 'none',
      colorMode: 'light',
      componentStyles: {
        buttonSize: 'medium',
        buttonVariant: 'outlined',
        cardHoverEffect: 'none',
        cardStyle: 'flat',
        enableHoverAnimations: true,
        enableScrollReveal: true,
        footerStyle: 'dark',
        imageStyle: 'default',
        linkStyle: 'underline-hover',
        navbarStyle: 'transparent',
      },
      lightMode: {
        accent: '#B8A47E',
        accentForeground: '#141414',
        background: '#FAF8F4',
        border: '#E4DED3',
        card: '#FFFFFF',
        foreground: '#141414',
        muted: '#F1EDE6',
        mutedForeground: '#6E6860',
        primary: '#141414',
        primaryForeground: '#FAF8F4',
      },
      spacing: 'comfortable',
      typography: {
        baseFontSize: '17',
        bodyFont: 'Manrope',
        headingFont: 'Playfair Display',
        headingWeight: '400',
        letterSpacing: 'preset',
        lineHeight: '1.6',
      },
      visualEffects: {
        borderStyle: 'solid',
        effectStyle: 'flat',
        shadowIntensity: 'none',
      },
    },
  },
  description:
    'Out of Office: a luxury travel magazine. A masthead over a cinematic hero, round features, editorial story tiles, hairline rules and quiet motion.',
  name: 'OOO',
  pageTemplates: { wide: { label: 'Wide (Out of Office)' } },
  parent: 'base',
  screenshot: '/themes/ooo/screenshot.png',
  slug: 'ooo',
  supports: { comments: true, menus: ['header', 'footer'], search: true, sidebar: false },
  version: '2.0.0',
})

/**
 * Boilerplate-level defaults. Editors change the live values in the admin
 * (Globals > Site settings); these are the fallbacks and seed values.
 * Override with env vars to rebrand a new project without editing code.
 */
export const siteConfig = {
  name: process.env.SITE_NAME || 'Out Of Office',
  tagline: process.env.SITE_TAGLINE || 'Notes from working somewhere else.',
  footerText: process.env.SITE_FOOTER_TEXT || `© ${process.env.SITE_NAME || 'Out Of Office'}`,
  locale: process.env.SITE_LOCALE || 'en-GB',
} as const

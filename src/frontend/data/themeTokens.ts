import { getThemeHtmlAttributes } from '@kilivi/payloadcms-theme-management/utils/themeHtmlAttributes'
import { resolveThemeConfiguration } from '@kilivi/payloadcms-theme-management/utils/resolveThemeConfiguration'
import type { Payload } from 'payload'

import { backgroundLuminance } from '@/utilities/color'

/**
 * Appearance (colours, fonts, navbar and footer style) as html attributes, plus the light-palette
 * fix. Appearance has no versions, so `findGlobal` must not pass `draft: true`.
 */
export async function loadThemeTokens(payload: Payload) {
  const appearance = await payload.findGlobal({
    slug: 'appearance-settings',
  })
  const theme = resolveThemeConfiguration(appearance.themeConfiguration)
  // This site has no visitor color-mode switch. An explicit Light or Dark
  // choice stays put; Auto still follows the system.
  const htmlAttributes = getThemeHtmlAttributes({
    ...theme,
    allowColorModeToggle: false,
  })
  // Some presets, including Neon Cyberpunk, ship the same dark colours for
  // both modes. Light should still be a light page.
  const lightBackground =
    theme.lightMode && typeof theme.lightMode === 'object' && 'background' in theme.lightMode
      ? theme.lightMode.background
      : null
  const lightPaletteIsDark =
    theme.colorMode === 'light' &&
    (backgroundLuminance(typeof lightBackground === 'string' ? lightBackground : null) ?? 1) < 0.4

  return { appearance, htmlAttributes, lightPaletteIsDark }
}

import { resolveMenu, type StoredMenu } from '@extantape/payload-plugin-menu'
import { draftMode } from 'next/headers'
import { unstable_cache } from 'next/cache'
import { getPayload } from 'payload'
import { cache } from 'react'

import { menuDocHref, menuRoutes } from '@/menus'
import config from '@/payload.config'
import { siteConfig } from '@/site.config'
import type { ChromeProps } from '@/themes/contract'
import { CACHE_TAGS } from '@/utilities/cacheTags'

export function logoFrom(logo: unknown): { alt: string; url: string } | null {
  if (!logo || typeof logo !== 'object' || !('url' in logo)) return null
  const url = logo.url
  if (typeof url !== 'string' || !url) return null
  const alt = 'alt' in logo && typeof logo.alt === 'string' ? logo.alt : ''
  return { alt, url }
}

export function textValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value : fallback
}

/** True while Next draft mode is on (live preview, unsaved edits). Cached reads are skipped then. */
export async function isDraftRequest(): Promise<boolean> {
  try {
    return (await draftMode()).isEnabled
  } catch {
    return false
  }
}

async function readChromeData() {
  const payload = await getPayload({ config })
  const [settings, header, footer] = await Promise.all([
    payload.findGlobal({ depth: 1, slug: 'site-settings' }),
    payload.find({ collection: 'menus', depth: 1, limit: 1, where: { location: { equals: 'header' } } }),
    payload.find({ collection: 'menus', depth: 1, limit: 1, where: { location: { equals: 'footer' } } }),
  ])
  return { footer: footer.docs[0] ?? null, header: header.docs[0] ?? null, settings }
}

/**
 * Site settings and both menus, shared across requests. The `site-settings` and `menus` tags are
 * cleared by the hooks in `src/cacheRevalidation.ts`. Draft mode bypasses it.
 */
const readChromeDataCached = unstable_cache(readChromeData, ['chrome-data'], {
  tags: [CACHE_TAGS.settings, CACHE_TAGS.menus],
})

/** Site settings and the two menus, shaped for the theme layout. */
export const loadChrome = cache(async () => {
  const payload = await getPayload({ config })
  const { footer, header, settings } = (await isDraftRequest()) ? await readChromeData() : await readChromeDataCached()

  const resolveOptions = {
    docHref: menuDocHref,
    routes: menuRoutes,
    signedIn: false,
  }

  const chrome: ChromeProps = {
    adminPath: payload.config.routes.admin,
    footerMenu: resolveMenu((footer as StoredMenu | null) ?? null, resolveOptions),
    footerText: textValue(settings.footerText),
    headerMenu: resolveMenu((header as StoredMenu | null) ?? null, resolveOptions),
    language: textValue(settings.language, siteConfig.locale),
    logo: logoFrom(settings.logo),
    showAdminLink: settings.showAdminLink !== false,
    showTaglineInHeader: settings.showTaglineInHeader === true,
    siteTitle: textValue(settings.siteTitle, siteConfig.name),
    tagline: textValue(settings.tagline),
  }

  return { chrome, payload, settings }
})

import { resolveMenu, type StoredMenu } from '@extantape/payload-plugin-menu'
import { getPayload } from 'payload'
import { cache } from 'react'

import { menuDocHref, menuRoutes } from '@/menus'
import config from '@/payload.config'
import { siteConfig } from '@/site.config'
import type { ChromeProps } from '@/themes/contract'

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

/** Site settings and the two menus, shaped for the theme layout. */
export const loadChrome = cache(async () => {
  const payload = await getPayload({ config })
  const [settings, header, footer] = await Promise.all([
    payload.findGlobal({
      depth: 1,
      slug: 'site-settings',
    }),
    payload.find({
      collection: 'menus',
      depth: 1,
      limit: 1,
      where: {
        location: {
          equals: 'header',
        },
      },
    }),
    payload.find({
      collection: 'menus',
      depth: 1,
      limit: 1,
      where: {
        location: {
          equals: 'footer',
        },
      },
    }),
  ])

  const resolveOptions = {
    docHref: menuDocHref,
    routes: menuRoutes,
    signedIn: false,
  }

  const chrome: ChromeProps = {
    adminPath: payload.config.routes.admin,
    footerMenu: resolveMenu((footer.docs[0] as StoredMenu | undefined) ?? null, resolveOptions),
    footerText: textValue(settings.footerText),
    headerMenu: resolveMenu((header.docs[0] as StoredMenu | undefined) ?? null, resolveOptions),
    language: textValue(settings.language, siteConfig.locale),
    logo: logoFrom(settings.logo),
    showAdminLink: settings.showAdminLink !== false,
    showTaglineInHeader: settings.showTaglineInHeader === true,
    siteTitle: textValue(settings.siteTitle, siteConfig.name),
    tagline: textValue(settings.tagline),
  }

  return { chrome, payload, settings }
})

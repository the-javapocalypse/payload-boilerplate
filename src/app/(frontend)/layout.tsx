import Link from 'next/link'
import { backgroundLuminance } from '@/utilities/color'
import { resolveMenu, type StoredMenu } from '@extantape/payload-plugin-menu'
import { ThemeLivePreviewSync } from '@kilivi/payloadcms-theme-management/components/ThemeLivePreviewSync'
import { ServerThemeInjector } from '@kilivi/payloadcms-theme-management/server'
import { getThemeHtmlAttributes } from '@kilivi/payloadcms-theme-management/utils/themeHtmlAttributes'
import { resolveThemeConfiguration } from '@kilivi/payloadcms-theme-management/utils/resolveThemeConfiguration'
import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { getPayload } from 'payload'
import React from 'react'

import { menuDocHref, menuRoutes } from '@/menus'
import config from '@/payload.config'
import { RefreshRouteOnSave } from './posts/RefreshRouteOnSave'
import { SiteNav } from './SiteNav'
import './styles.css'
import { siteConfig } from '@/site.config'

function logoFrom(logo: unknown): { alt: string; url: string } | null {
  if (!logo || typeof logo !== 'object' || !('url' in logo)) return null
  const url = logo.url
  if (typeof url !== 'string' || !url) return null
  const alt = 'alt' in logo && typeof logo.alt === 'string' ? logo.alt : ''
  return { alt, url }
}

function textValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value : fallback
}

async function loadChrome() {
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

  return {
    footerMenu: resolveMenu((footer.docs[0] as StoredMenu | undefined) ?? null, resolveOptions),
    footerText: textValue(settings.footerText),
    language: textValue(settings.language, siteConfig.locale),
    logo: logoFrom(settings.logo),
    payload,
    settings,
    showAdminLink: settings.showAdminLink !== false,
    showTaglineInHeader: settings.showTaglineInHeader === true,
    siteTitle: textValue(settings.siteTitle, siteConfig.name),
    tagline: textValue(settings.tagline),
    headerMenu: resolveMenu((header.docs[0] as StoredMenu | undefined) ?? null, resolveOptions),
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const chrome = await loadChrome()
  const icon = logoFrom(chrome.settings.siteIcon)

  return {
    description: chrome.tagline || siteConfig.name,
    ...(icon ? { icons: { icon: icon.url } } : {}),
    title: chrome.siteTitle,
  }
}

export default async function RootLayout(props: { children: React.ReactNode }) {
  const { children } = props
  const { isEnabled: isDraft } = await draftMode()
  const chrome = await loadChrome()
  const { payload } = chrome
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
  return (
    <html lang={chrome.language} {...htmlAttributes}>
      <head>
        <ServerThemeInjector themeConfiguration={appearance.themeConfiguration} />
      </head>
      <body>
        {isDraft ? <RefreshRouteOnSave /> : null}
        {isDraft ? (
          <ThemeLivePreviewSync
            initialData={appearance as unknown as Record<string, unknown>}
            serverURL={process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'}
          />
        ) : null}
        {lightPaletteIsDark ? (
          <style>{`html[data-theme-mode="light"]{--background:#fff;--foreground:#1c1c1c;--card:#fff;--muted:#f4f4f5;--border:#e4e4e7;color-scheme:light}`}</style>
        ) : null}
        <header className="site-header">
          <div className="site-header-inner">
            <div className="site-brand">
              <p className="site-title">
                {chrome.logo ? (
                  <img alt={chrome.logo.alt} className="site-logo" src={chrome.logo.url} />
                ) : null}
                <Link href="/">{chrome.siteTitle}</Link>
              </p>
              {chrome.showTaglineInHeader && chrome.tagline ? (
                <p className="site-tagline">{chrome.tagline}</p>
              ) : null}
            </div>
            <SiteNav
              items={chrome.headerMenu.items}
              label="Site"
              topLevelIcons={chrome.headerMenu.topLevelIcons}
              variant="header"
            />
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="site-footer-inner">
            <SiteNav
              items={chrome.footerMenu.items}
              label="Footer"
              topLevelIcons={chrome.footerMenu.topLevelIcons}
              variant="footer"
            />
            {chrome.footerText ? <p>{chrome.footerText}</p> : null}
            {chrome.showAdminLink ? <a href={payload.config.routes.admin}>Admin</a> : null}
          </div>
        </footer>
      </body>
    </html>
  )
}

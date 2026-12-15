import { ThemeLivePreviewSync } from '@kilivi/payloadcms-theme-management/components/ThemeLivePreviewSync'
import { ServerThemeInjector } from '@kilivi/payloadcms-theme-management/server'
import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import React from 'react'

import { AdsScripts } from '@/ads/AdsScripts'
import { loadAds } from '@/ads/data'
import { AnalyticsRoot } from '@/analytics/client/AnalyticsRoot'
import { trackerConfig } from '@/analytics/config'
import { AdminBar, getAdminBarUser } from '@/frontend/AdminBar'
import { loadChrome, logoFrom } from '@/frontend/data/chrome'
import { loadThemeTokens } from '@/frontend/data/themeTokens'
import { RefreshRouteOnSave } from '@/frontend/RefreshRouteOnSave'
import { SiteSettingsLivePreview } from '@/frontend/SiteSettingsLivePreview'
import { siteConfig } from '@/site.config'
import { absoluteUrl, serverUrl } from '@/utilities/seo'
import { getActiveTheme } from '@/themes/resolve'
// Every installed theme's stylesheet is bundled; each is scoped under html[data-site-theme="<slug>"].
import '@/themes/registry.styles.generated'
import '@/ads/ads.css'

export async function generateMetadata(): Promise<Metadata> {
  const { chrome, settings } = await loadChrome()
  const icon = logoFrom(settings.siteIcon)

  return {
    alternates: {
      types: { 'application/rss+xml': [{ title: chrome.siteTitle, url: absoluteUrl(serverUrl(), '/feed.xml') }] },
    },
    description: chrome.tagline || siteConfig.name,
    ...(icon ? { icons: { icon: icon.url } } : {}),
    ...(settings.discourageSearchEngines ? { robots: { follow: false, index: false } } : {}),
    title: chrome.siteTitle,
  }
}

export default async function RootLayout(props: { children: React.ReactNode }) {
  const { children } = props
  const { isEnabled: isDraft } = await draftMode()
  const { chrome, payload } = await loadChrome()
  const { appearance, htmlAttributes, lightPaletteIsDark } = await loadThemeTokens()
  const theme = await getActiveTheme()
  // Signed-in users get the admin bar; anonymous visitors (no auth cookie) skip this entirely. Never in draft/preview mode.
  const adminBarUser = isDraft ? null : await getAdminBarUser(payload)
  const { Layout } = theme
  const ads = await loadAds()
  // Core analytics: anonymous visitors only, never in draft/preview (docs/analytics.md).
  const analytics = isDraft || adminBarUser ? null : trackerConfig()

  return (
    <html lang={chrome.language} data-site-theme={theme.slug} {...htmlAttributes}>
      <head>
        <ServerThemeInjector themeConfiguration={appearance.themeConfiguration} />
      </head>
      <body
        className={
          [
            adminBarUser ? 'has-admin-bar' : '',
            ads?.settings.stickySidebar !== false && ads ? 'has-sticky-ad-sidebar' : '',
            ads?.settings.inread?.sticky && ads ? 'has-sticky-inread-ads' : '',
          ]
            .filter(Boolean)
            .join(' ') || undefined
        }
        data-ads-draft={isDraft ? 'true' : undefined}
      >
        {adminBarUser ? <AdminBar adminPath={chrome.adminPath} siteTitle={chrome.siteTitle} user={adminBarUser} /> : null}
        {isDraft ? <RefreshRouteOnSave /> : null}
        {isDraft ? <SiteSettingsLivePreview /> : null}
        {isDraft ? (
          <ThemeLivePreviewSync
            initialData={appearance as unknown as Record<string, unknown>}
            serverURL={process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'}
          />
        ) : null}
        {lightPaletteIsDark ? (
          <style>{`html[data-theme-mode="light"]{--background:#fff;--foreground:#1c1c1c;--card:#fff;--muted:#f4f4f5;--border:#e4e4e7;color-scheme:light}`}</style>
        ) : null}
        <Layout {...chrome} showSearch={theme.supports.search}>{children}</Layout>
        {analytics ? <AnalyticsRoot config={analytics} /> : null}
        <AdsScripts ads={ads} isDraft={isDraft} />
      </body>
    </html>
  )
}

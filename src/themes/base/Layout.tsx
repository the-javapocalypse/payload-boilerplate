import Link from 'next/link'
import React from 'react'

import type { LayoutProps } from '../contract'
import { HeaderMenu } from './HeaderMenu'
import { SearchForm } from './SearchForm'
import { SiteNav } from './SiteNav'

/**
 * Site chrome. The `.site-header` / `.site-footer` bars must stay free of background, border,
 * radius, shadow and blur: Appearance paints them from `data-navbar-style` / `data-footer-style`.
 */
export function Layout({ adminPath, children, showSearch, ...chrome }: LayoutProps) {
  return (
    <>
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
          {chrome.headerMenu.items.length > 0 || showSearch ? (
            <HeaderMenu>
              <SiteNav
                items={chrome.headerMenu.items}
                label="Site"
                topLevelIcons={chrome.headerMenu.topLevelIcons}
                variant="header"
              />
              {showSearch ? <SearchForm /> : null}
            </HeaderMenu>
          ) : null}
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
          {chrome.showAdminLink ? <a href={adminPath}>Admin</a> : null}
        </div>
      </footer>
    </>
  )
}

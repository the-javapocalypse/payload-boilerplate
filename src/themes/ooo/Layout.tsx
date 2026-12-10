import Link from 'next/link'
import React from 'react'

import type { LayoutProps } from '../contract'
import { HeaderMenu } from '../base/HeaderMenu'
import { SearchForm } from '../base/SearchForm'
import { SiteNav } from '../base/SiteNav'

/**
 * Logo at the left, navigation at the right. `.site-header` / `.site-footer` stay unpainted:
 * Appearance owns their background, border, shadow and blur. The hairline sits on the inner row.
 */
export function Layout({ adminPath, children, showSearch, ...chrome }: LayoutProps) {
  return (
    <>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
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
            <HeaderMenu toggleStyle="icon-label">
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
      <main id="content">{children}</main>
      <footer className="site-footer">
        <div className="site-footer-inner">
          <SiteNav
            items={chrome.footerMenu.items}
            label="Footer"
            topLevelIcons={chrome.footerMenu.topLevelIcons}
            variant="footer"
          />
          <div className="site-footer-meta">
            {chrome.footerText ? <p>{chrome.footerText}</p> : null}
            {chrome.showAdminLink ? <a href={adminPath}>Admin</a> : null}
          </div>
        </div>
      </footer>
    </>
  )
}

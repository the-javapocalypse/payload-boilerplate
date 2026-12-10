import type { ResolvedMenu } from '@extantape/payload-plugin-menu'
import Link from 'next/link'
import React from 'react'

import type { LayoutProps } from '../contract'
import { HeaderMenu } from '../base/HeaderMenu'
import { SearchForm } from '../base/SearchForm'
import { SiteNav } from '../base/SiteNav'
import { SearchIcon } from './icons'
import { OooMotion } from './Motion'
import { Wordmark } from './Wordmark'

type MenuItem = ResolvedMenu['items'][number]

/** Header menu items styled as buttons (menu item appearance "button") become the utility links. */
export function isUtilityItem(item: MenuItem): boolean {
  return item.kind === 'link' && item.appearance === 'button'
}

/** The uploaded logo when there is one, otherwise the OOO wordmark. The site title stays as text. */
function Brand({ logo, siteTitle }: Pick<LayoutProps, 'logo' | 'siteTitle'>) {
  return (
    <>
      {logo ? <img alt={logo.alt} className="site-logo" src={logo.url} /> : <Wordmark />}
      <span className="screen-reader-text">{siteTitle}</span>
    </>
  )
}

/**
 * The OOO masthead: search at the left, the wordmark centred with the tagline in italic serif under
 * it, utility links and the menu toggle at the right, then a hairline-ruled row of section links.
 *
 * `.site-header` / `.site-footer` stay unpainted (Appearance paints them from `data-navbar-style` /
 * `data-footer-style`). The solid state on scroll is a child layer (`.ooo-masthead-backdrop`)
 * faded in by CSS when `OooMotion` marks the header `data-scrolled="true"`.
 *
 * The menu toggle is visible at every width: it opens a full-screen panel with every header link
 * and the search form. Above the breakpoint the section row and the utility links are also shown
 * inline; below it the section row scrolls sideways and the utility links live in the panel.
 */
export function Layout({ adminPath, children, showSearch, ...chrome }: LayoutProps) {
  const items = chrome.headerMenu.items
  const utility = items.filter(isUtilityItem)
  const sections = items.filter((item) => !isUtilityItem(item))
  const showTagline = chrome.showTaglineInHeader && Boolean(chrome.tagline)

  return (
    <>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <header className="site-header ooo-masthead" data-ooo-header="">
        <div aria-hidden="true" className="ooo-masthead-backdrop" />
        <div className="site-header-inner">
          <div className="ooo-masthead-bar">
            <div className="ooo-masthead-start">
              {showSearch ? (
                <Link className="ooo-icon-link" data-magnetic="" href="/search">
                  <SearchIcon />
                  <span className="screen-reader-text">Search</span>
                </Link>
              ) : null}
            </div>
            <div className="site-brand">
              <p className="site-title">
                <Link href="/">
                  <Brand logo={chrome.logo} siteTitle={chrome.siteTitle} />
                </Link>
              </p>
              {showTagline ? <p className="site-tagline">{chrome.tagline}</p> : null}
            </div>
            <div className="ooo-masthead-end">
              {utility.length ? (
                <div className="ooo-utility">
                  <SiteNav items={utility} label="Utility" topLevelIcons="hide" variant="header" />
                </div>
              ) : null}
              {items.length > 0 || showSearch ? (
                <HeaderMenu toggleStyle="icon-label">
                  <div className="ooo-menu-inner">
                    <SiteNav
                      items={items}
                      label="Site"
                      topLevelIcons={chrome.headerMenu.topLevelIcons}
                      variant="header"
                    />
                    {showSearch ? <SearchForm id="ooo-menu-search" /> : null}
                  </div>
                </HeaderMenu>
              ) : null}
            </div>
          </div>
          {sections.length ? (
            <div className="ooo-sections">
              <SiteNav
                items={sections}
                label="Sections"
                topLevelIcons={chrome.headerMenu.topLevelIcons}
                variant="header"
              />
            </div>
          ) : null}
        </div>
      </header>
      <OooMotion />
      <main id="content">{children}</main>
      <footer className="site-footer">
        <div className="site-footer-inner">
          <div className="ooo-footer-brand">
            <Link className="ooo-footer-mark" href="/">
              <Brand logo={chrome.logo} siteTitle={chrome.siteTitle} />
            </Link>
            {chrome.tagline ? <p className="ooo-footer-tagline">{chrome.tagline}</p> : null}
          </div>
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

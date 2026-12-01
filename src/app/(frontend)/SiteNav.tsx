import type {
  ResolvedHeading,
  ResolvedLink,
  ResolvedMenu,
} from '@extantape/payload-plugin-menu'
import React, { Suspense } from 'react'

import { MenuAnchor, NavDropdown } from './SiteNavControls'

type MenuEntry = ResolvedLink | ResolvedHeading

function EntryLabel({
  icon,
  icons,
  label,
}: {
  icon: string | null
  icons: ResolvedMenu['topLevelIcons']
  label: string
}) {
  if (!icon || icons === 'hide') return label

  return (
    <>
      <span aria-hidden="true" className={icons === 'mobile' ? 'nav-icon nav-icon-mobile' : 'nav-icon'}>
        {icon}{' '}
      </span>
      <span className={icons === 'mobile' ? 'nav-label' : undefined}>{label}</span>
    </>
  )
}

function PlainAnchor({
  children,
  className,
  href,
  newTab,
}: {
  children: React.ReactNode
  className?: string
  href: string
  newTab?: boolean
}) {
  return (
    <a
      className={className}
      href={href}
      rel={newTab ? 'noreferrer' : undefined}
      target={newTab ? '_blank' : undefined}
    >
      {children}
    </a>
  )
}

function CurrentLink({
  children,
  className,
  href,
  newTab,
}: {
  children: React.ReactNode
  className?: string
  href: string
  newTab?: boolean
}) {
  return (
    <Suspense fallback={<PlainAnchor className={className} href={href} newTab={newTab}>{children}</PlainAnchor>}>
      <MenuAnchor className={className} href={href} newTab={newTab}>
        {children}
      </MenuAnchor>
    </Suspense>
  )
}

function groupEntries(entries: MenuEntry[]): { heading: string | null; id: string; links: ResolvedLink[] }[] {
  const groups: { heading: string | null; id: string; links: ResolvedLink[] }[] = []
  let current: { heading: string | null; id: string; links: ResolvedLink[] } = {
    heading: null,
    id: 'start',
    links: [],
  }

  for (const entry of entries) {
    if (entry.kind === 'heading') {
      if (current.heading || current.links.length > 0) groups.push(current)
      current = { heading: entry.label, id: entry.id, links: [] }
      continue
    }
    current.links.push(entry)
  }

  if (current.heading || current.links.length > 0) groups.push(current)
  return groups
}

export function SiteNav({
  items,
  label,
  topLevelIcons,
  variant,
}: {
  items: ResolvedMenu['items']
  label: string
  topLevelIcons: ResolvedMenu['topLevelIcons']
  variant: 'footer' | 'header'
}) {
  if (items.length === 0) return null

  if (variant === 'footer') {
    const links = items.filter((item) => item.kind === 'link')
    const columns = items.filter((item) => item.kind === 'dropdown')

    return (
      <nav aria-label={label} className="site-footer-nav">
        {links.length > 0 ? (
          <ul className="site-footer-links">
            {links.map((item) => (
              <li key={item.id}>
                <CurrentLink href={item.href} newTab={item.newTab}>
                  <EntryLabel icon={item.icon} icons={topLevelIcons} label={item.label} />
                </CurrentLink>
              </li>
            ))}
          </ul>
        ) : null}
        {columns.length > 0 ? (
          <div className="footer-columns">
            {columns.map((column) => (
              <section className="footer-column" key={column.id}>
                <p className="footer-column-title">{column.label}</p>
                {groupEntries(column.items).map((group) => (
                  <div key={group.id}>
                    {group.heading ? <p className="footer-group-title">{group.heading}</p> : null}
                    <ul>
                      {group.links.map((link) => (
                        <li key={link.id}>
                          <CurrentLink href={link.href} newTab={link.newTab}>
                            {link.label}
                          </CurrentLink>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            ))}
          </div>
        ) : null}
      </nav>
    )
  }

  return (
    <nav aria-label={label} className="site-nav">
      {items.map((item) => {
        if (item.kind === 'link') {
          return (
            <CurrentLink
              className={item.appearance === 'button' ? 'nav-button' : undefined}
              href={item.href}
              key={item.id}
              newTab={item.newTab}
            >
              <EntryLabel icon={item.icon} icons={topLevelIcons} label={item.label} />
            </CurrentLink>
          )
        }

        return (
          <NavDropdown key={item.id} label={item.label}>
            <ul>
              {item.items.map((entry) =>
                entry.kind === 'heading' ? (
                  <li className="nav-dropdown-heading" key={entry.id}>
                    {entry.label}
                  </li>
                ) : (
                  <li key={entry.id}>
                    <CurrentLink href={entry.href} newTab={entry.newTab}>
                      {entry.label}
                    </CurrentLink>
                  </li>
                ),
              )}
            </ul>
          </NavDropdown>
        )
      })}
    </nav>
  )
}

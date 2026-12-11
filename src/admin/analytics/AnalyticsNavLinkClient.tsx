'use client'

import { usePathname } from 'next/navigation'
import React from 'react'

const HREF = '/admin/analytics'

/** Same markup and classes as Payload's own nav links, so it inherits their look in both themes. */
export function AnalyticsNavLinkClient() {
  const pathname = usePathname() ?? ''
  const active = pathname === HREF || pathname.startsWith(`${HREF}/`)
  return (
    <div className="ooo-an-nav">
      <a aria-current={active ? 'page' : undefined} className="nav__link" href={HREF} id="nav-analytics">
        {active ? <div className="nav__link-indicator" /> : null}
        <span className="nav__link-label">Analytics</span>
      </a>
    </div>
  )
}

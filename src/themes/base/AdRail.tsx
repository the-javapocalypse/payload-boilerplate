import React from 'react'

import type { TemplateAds } from '../contract'

/** The sidebar ad column. A theme may restyle `.ad-rail`; the ids and classes are the contract. */
export function AdRail({ sidebar }: { sidebar: React.ReactNode }) {
  return (
    <aside aria-label="Advertisements" className="ad-rail" id="secondary">
      {sidebar}
    </aside>
  )
}

/**
 * Wraps a template's content with the ad rail. At 1200px and wider the rail sits beside the content
 * column (the column keeps its own width, it is centred in the space left of the rail); below that
 * it flows after the content. Without a sidebar it renders the children untouched.
 */
export function WithAdRail({ ads, children }: { ads?: TemplateAds; children: React.ReactNode }) {
  if (!ads?.sidebar) return <>{children}</>
  return (
    <div className="ad-layout">
      <div className="ad-layout-main">{children}</div>
      <AdRail sidebar={ads.sidebar} />
    </div>
  )
}

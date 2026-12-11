import React from 'react'

import { canViewAnalytics, type Viewer } from '@/analytics/service'

import { AnalyticsNavLinkClient } from './AnalyticsNavLinkClient'

/** Sidebar entry (Payload `beforeNavLinks`): administrators and editors only. */
export function AnalyticsNavLink({ user }: { user?: Viewer }) {
  if (!canViewAnalytics(user)) return null
  return <AnalyticsNavLinkClient />
}

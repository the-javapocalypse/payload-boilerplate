import React from 'react'

import { buildQuery } from '@/analytics/range'
import { canViewAnalytics, type AnalyticsService, type Viewer } from '@/analytics/service'

import { ANALYTICS_PATH } from './AnalyticsPanel'
import { ContentLink } from './charts'
import { loadWidgets } from './data'
import { formatCount, formatDuration, formatPercent } from './format'

/** Compact "Analytics" card for the Dashboard: 30-day totals and the top 5 articles. Admin/editor only. */
export async function AnalyticsDashboardCard({ service, user }: { service: AnalyticsService; user: Viewer }) {
  if (!canViewAnalytics(user)) return null
  let body: React.ReactNode
  if (!service.configured) {
    body = (
      <p className="ooo-dash__empty">
        Not configured. <a href={ANALYTICS_PATH}>Set up analytics</a>
      </p>
    )
  } else {
    const query = buildQuery({ limit: 5, range: '30d' })
    const { adPerformance, overview, topContent } = await loadWidgets(service, user, query, ['overview', 'topContent', 'adPerformance'])
    const ads = adPerformance?.data?.totals
    const totals = overview?.data?.current
    const items = topContent?.data?.items ?? []
    body =
      overview?.status === 'error' && topContent?.status === 'error' ? (
        <p className="ooo-dash__empty">Analytics could not be loaded right now.</p>
      ) : (
        <>
          {totals ? (
            <ul className="ooo-dash__glance">
              <li>
                <strong>{formatCount(totals.pageViews)}</strong> page views
              </li>
              <li>
                <strong>{formatCount(totals.sessions)}</strong> sessions
              </li>
              <li>
                <strong>{formatCount(totals.articleViews)}</strong> article views
              </li>
              <li>
                <strong>{formatDuration(totals.avgEngagedSeconds)}</strong> avg. reading
              </li>
            </ul>
          ) : null}
          <h3>Most viewed, last 30 days</h3>
          {items.length ? (
            <ul className="ooo-dash__list">
              {items.map((item) => (
                <li key={item.content.id}>
                  <ContentLink content={item.content} />
                  <span>{formatCount(item.views)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ooo-dash__empty">No views yet.</p>
          )}
          {ads && ads.impressions > 0 ? (
            <>
              <h3>Custom ads, last 30 days</h3>
              <ul className="ooo-dash__glance" data-testid="analytics-ads-summary">
                <li>
                  <strong>{formatCount(ads.impressions)}</strong> impressions
                </li>
                <li>
                  <strong>{formatCount(ads.clicks)}</strong> clicks
                </li>
                <li>
                  <strong>{formatPercent(ads.ctr, 2)}</strong> CTR
                </li>
              </ul>
            </>
          ) : null}
        </>
      )
  }
  return (
    <section className="ooo-dash__card" data-testid="analytics-summary">
      <h2>
        Analytics{service.providerId === 'demo' ? <span className="ooo-an-badge ooo-an-badge--demo">Demo data</span> : null}
      </h2>
      {body}
      <p className="ooo-dash__more">
        <a href={ANALYTICS_PATH}>Open Analytics →</a>
      </p>
    </section>
  )
}

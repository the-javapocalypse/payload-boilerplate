import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter, SetStepNav } from '@payloadcms/ui'
import type { AdminViewServerProps } from 'payload'
import React from 'react'

import { buildQuery } from '@/analytics/range'
import { getAnalyticsService } from '@/analytics/server'
import { canViewAnalytics, type AnalyticsService, type Viewer } from '@/analytics/service'
import type { AnalyticsQuery } from '@/analytics/types'

import { requireAdminUser } from '../requireUser'
import { refreshAnalytics } from './actions'
import { AnalyticsPanel, ANALYTICS_PATH } from './AnalyticsPanel'
import { loadWidgets } from './data'

const first = (value: unknown) => (Array.isArray(value) ? value[0] : value)

/** Builds the panel props for a viewer (shared by the view and tests). */
export async function analyticsPanelProps(service: AnalyticsService, viewer: Viewer, query: AnalyticsQuery) {
  // Journeys/related focus on the selected article; the other widgets ignore the focus.
  const focusKinds = new Set(['journeys', 'related'])
  const results = await loadWidgets(service, viewer, query, undefined, (kind) =>
    focusKinds.has(kind) ? query : { ...query, postId: undefined },
  )
  const focusOptions = (results.topContent?.data?.items ?? []).map((item) => ({ id: item.content.id, title: item.content.title }))
  return { focusOptions, results }
}

/** Analytics (`/admin/analytics`): administrators and editors. Data comes only from the analytics service. */
export async function AnalyticsView(props: AdminViewServerProps) {
  const { initPageResult, params, searchParams } = props
  const user = requireAdminUser(props, ANALYTICS_PATH)
  const { permissions, req, visibleEntities } = initPageResult
  const search = (await searchParams) ?? {}

  let body: React.ReactNode
  if (!canViewAnalytics(user)) {
    body = (
      <>
        <h1 className="list-header__title ooo-an__title">Analytics</h1>
        <p>Only administrators and editors can see analytics.</p>
      </>
    )
  } else {
    const service = getAnalyticsService()
    const query = buildQuery({ limit: 10, postId: first(search.post), range: first(search.range) })
    const { focusOptions, results } = await analyticsPanelProps(service, user, query)
    body = (
      <AnalyticsPanel
        focusOptions={focusOptions}
        provider={{ id: service.providerId, label: service.providerLabel, status: service.status }}
        query={query}
        refreshAction={refreshAnalytics}
        results={results}
      />
    )
  }

  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={initPageResult.locale}
      params={params}
      payload={req.payload}
      permissions={permissions}
      searchParams={searchParams}
      user={req.user ?? undefined}
      viewType="list"
      visibleEntities={visibleEntities}
    >
      <SetStepNav nav={[{ label: 'Analytics' }]} />
      <Gutter>{body}</Gutter>
    </DefaultTemplate>
  )
}

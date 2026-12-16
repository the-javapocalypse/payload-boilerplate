import React from 'react'

import { rangeLabel } from '@/analytics/range'
import { RANGE_PRESETS, type AnalyticsQuery, type ProviderStatus } from '@/analytics/types'

import type { WidgetResults } from './data'
import { formatTime } from './format'
import {
  OverviewTiles,
  WidgetCard,
  isEmpty,
  renderAdPerformance,
  renderCategories,
  renderEngagement,
  renderInterests,
  renderJourneys,
  renderLocations,
  renderRelated,
  renderTopContent,
  renderTrafficSources,
  renderTrending,
} from './widgets'

export const ANALYTICS_PATH = '/admin/analytics'

/** Shown under the page title, like a collection's admin description. */
export const ANALYTICS_DESCRIPTION = 'Traffic, reading and ad performance for your site, from your analytics provider.'

export interface PanelProps {
  query: AnalyticsQuery
  results: WidgetResults
  provider: { id: string; label: string; status: ProviderStatus }
  /** Articles offered in the focus picker (journeys, related). */
  focusOptions: { id: string; title: string }[]
  /** Server action for the Refresh button; omitted in static renders. */
  refreshAction?: (formData: FormData) => Promise<void>
}

function href(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams(
    Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])),
  )
  const qs = search.toString()
  return qs ? `${ANALYTICS_PATH}?${qs}` : ANALYTICS_PATH
}

/** The analytics page body: header, setup banner, overview tiles and the nine widgets. */
export function AnalyticsPanel({
  focusOptions,
  provider,
  query,
  refreshAction,
  results,
}: PanelProps) {
  const preset = query.range.preset
  const updated = Object.values(results).find((r) => r?.status === 'ok')?.generatedAt
  const focusPicker = focusOptions.length ? (
    <form action={ANALYTICS_PATH} className="ooo-an-focus" method="get">
      <input name="range" type="hidden" value={preset === 'custom' ? '' : preset} />
      <label className="ooo-an-sr" htmlFor="an-focus">
        Focus article
      </label>
      <select defaultValue={query.postId ?? ''} id="an-focus" name="post">
        <option value="">Most viewed article</option>
        {focusOptions.map((option) => (
          <option key={option.id} value={option.id}>
            {option.title}
          </option>
        ))}
      </select>
      <button className="btn btn--style-secondary btn--size-small" type="submit">
        Show
      </button>
    </form>
  ) : null

  return (
    <div className="ooo-an" data-provider={provider.id}>
      {/* Same title + description markup as Payload's collection list headers, so the page lines up with them. */}
      <header className="list-header ooo-an__intro">
        <div className="list-header__content">
          <div className="list-header__title-and-actions">
            <h1 className="list-header__title ooo-an__title">Analytics</h1>
          </div>
        </div>
        <div className="list-header__after-header-content">
          <div className="collection-list__sub-header">
            <div className="custom-view-description">{ANALYTICS_DESCRIPTION}</div>
          </div>
        </div>
      </header>
      <div className="ooo-an__header">
        <div>
          <p className="ooo-an__meta">
            {rangeLabel(query.range)}
            {provider.status.configured ? (
              <>
                {' · '}
                <span
                  className={`ooo-an-badge ooo-an-badge--${provider.id === 'demo' ? 'demo' : 'live'}`}
                >
                  {provider.label}
                </span>
              </>
            ) : null}
            {updated ? (
              <span className="ooo-an-muted"> · Updated {formatTime(updated)}</span>
            ) : null}
          </p>
        </div>
        <div className="ooo-an__controls">
          <nav aria-label="Time range" className="ooo-an-range">
            {RANGE_PRESETS.map((p) => (
              <a
                aria-current={p === preset ? 'page' : undefined}
                className={`ooo-an-range__item${p === preset ? ' ooo-an-range__item--active' : ''}`}
                href={href({ post: query.postId, range: p })}
                key={p}
              >
                {p.replace('d', ' days')}
              </a>
            ))}
          </nav>
          {refreshAction && provider.status.configured ? (
            <form action={refreshAction}>
              <input name="range" type="hidden" value={preset} />
              <button
                className="btn btn--style-secondary btn--size-small ooo-an-refresh"
                type="submit"
              >
                Refresh
              </button>
            </form>
          ) : null}
        </div>
      </div>

      {!provider.status.configured ? (
        <section
          aria-labelledby="an-setup-title"
          className="ooo-an-setup"
          data-testid="analytics-not-configured"
        >
          <h2 id="an-setup-title">Analytics is not configured</h2>
          <p>{provider.status.reason ?? 'No analytics provider is set up.'}</p>
          {provider.status.setup?.length ? (
            <ol>
              {provider.status.setup.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          ) : null}
        </section>
      ) : provider.id === 'demo' ? (
        <p className="ooo-an-notice">
          You are looking at <strong>sample data</strong> generated from your posts. Set{' '}
          <code>ANALYTICS_PROVIDER=posthog</code> to see real traffic.
        </p>
      ) : null}

      <OverviewTiles result={results.overview ?? null} />

      <div className="ooo-an-grid">
        <WidgetCard
          className="ooo-an-card--wide"
          hint="Most viewed articles"
          id="top-content"
          isEmpty={isEmpty.topContent}
          render={renderTopContent}
          result={results.topContent}
          title="Content performance"
        />
        <WidgetCard
          hint="Gaining traction vs the previous period"
          id="trending"
          isEmpty={isEmpty.trending}
          render={renderTrending}
          result={results.trending}
          title="Trending"
        />
        <WidgetCard
          hint="Reading time and scroll depth"
          id="engagement"
          isEmpty={isEmpty.engagement}
          render={renderEngagement}
          result={results.engagement}
          title="Engagement"
        />
        <WidgetCard
          hint="Most consumed categories"
          id="categories"
          isEmpty={isEmpty.categories}
          render={renderCategories}
          result={results.categories}
          title="Popular categories"
        />
        <WidgetCard
          hint="Topics readers spend time on"
          id="interests"
          isEmpty={isEmpty.interests}
          render={renderInterests}
          result={results.interests}
          title="Reader interests"
        />
        <WidgetCard
          className="ooo-an-card--wide"
          hint="What readers read before and after an article"
          id="journeys"
          isEmpty={isEmpty.journeys}
          render={renderJourneys}
          result={results.journeys}
          title="Reader journeys"
          toolbar={focusPicker}
        />
        <WidgetCard
          hint="Articles frequently read in the same session"
          id="related"
          isEmpty={isEmpty.related}
          render={renderRelated}
          result={results.related}
          title="Read together"
        />
        <WidgetCard
          hint="Where sessions come from"
          id="traffic-sources"
          isEmpty={isEmpty.trafficSources}
          render={renderTrafficSources}
          result={results.trafficSources}
          title="Traffic sources"
        />
        <WidgetCard
          className="ooo-an-card--wide"
          hint="Sessions by country and city"
          id="locations"
          isEmpty={isEmpty.locations}
          render={renderLocations}
          result={results.locations}
          title="Traffic locations"
        />
        <WidgetCard
          className="ooo-an-card--wide"
          emptyText="No custom ads yet"
          hint="Impressions, clicks and video plays of your own ads"
          id="ads"
          isEmpty={isEmpty.adPerformance}
          render={renderAdPerformance}
          result={results.adPerformance}
          title="Ads"
        />
      </div>
      {provider.status.configured ? (
        <p className="ooo-an-foot">
          Visitors are counted without cookies; signed-in users, previews and visitors with Do Not
          Track or Global Privacy Control are not tracked. Figures are cached for 5 minutes.
        </p>
      ) : null}
    </div>
  )
}

/**
 * Analytics widgets. Each is a plain function of a provider-agnostic `AnalyticsResult` (no hooks, no
 * data fetching), wrapped by `WidgetCard`, which renders loading-free states (not configured, error,
 * empty) and isolates rendering failures so one widget can never break the page.
 */
import React from 'react'

import type {
  AdPerformance,
  AdStats,
  AnalyticsResult,
  Engagement,
  JourneyStep,
  Journeys,
  Overview,
  PopularCategories,
  RelatedContent,
  TopContent,
  TrafficLocations,
  TrafficSources,
  Trending,
  UserInterests,
} from '@/analytics/types'

import { Bar, BarList, ContentLink, Delta, Sparkline, StackedBar } from './charts'
import { change, formatCount, formatDuration, formatPercent, sourceLabel } from './format'

type Status = AnalyticsResult<unknown>['status']

function StateMessage({ children, tone = 'muted' }: { children: React.ReactNode; tone?: 'muted' | 'error' | 'warn' }) {
  return <div className={`ooo-an-state ooo-an-state--${tone}`}>{children}</div>
}

export function WidgetCard<T>({
  className,
  emptyText,
  hint,
  id,
  isEmpty,
  render,
  result,
  title,
  toolbar,
}: {
  className?: string
  /** Replaces "No data for this period yet." */
  emptyText?: string
  hint?: string
  id: string
  isEmpty?: (data: T) => boolean
  render: (data: T) => React.ReactNode
  result: AnalyticsResult<T> | null | undefined
  title: string
  toolbar?: React.ReactNode
}) {
  let body: React.ReactNode
  const status: Status | 'missing' = result?.status ?? 'missing'
  if (!result || status === 'missing') {
    body = <StateMessage tone="error">This widget could not be loaded.</StateMessage>
  } else if (status === 'forbidden') {
    body = <StateMessage>Only administrators and editors can see analytics.</StateMessage>
  } else if (status === 'not_configured') {
    body = <StateMessage>Analytics is not configured yet. See the setup steps above.</StateMessage>
  } else if (status === 'error') {
    const rateLimited = result.error?.code === 'rate_limited'
    body = (
      <StateMessage tone={rateLimited ? 'warn' : 'error'}>
        <strong>{rateLimited ? 'Rate limited.' : 'Could not load this widget.'}</strong> {result.error?.message}
        {result.error?.retryAfter ? ` Try again in ${formatDuration(result.error.retryAfter)}.` : ''}
      </StateMessage>
    )
  } else if (!result.data || (isEmpty && isEmpty(result.data))) {
    body = <StateMessage>{emptyText ?? 'No data for this period yet.'}</StateMessage>
  } else {
    try {
      body = render(result.data)
    } catch {
      body = <StateMessage tone="error">This widget could not be displayed.</StateMessage>
    }
  }
  return (
    <section aria-labelledby={`an-${id}-title`} className={`ooo-an-card${className ? ` ${className}` : ''}`} data-status={status} data-widget={id}>
      <header className="ooo-an-card__head">
        <div>
          <h2 className="ooo-an-card__title" id={`an-${id}-title`}>
            {title}
          </h2>
          {hint ? <p className="ooo-an-card__hint">{hint}</p> : null}
        </div>
        {toolbar}
      </header>
      {result?.partial ? (
        <p className="ooo-an-card__partial" role="status">
          <span aria-hidden="true" className="ooo-an-card__partial-icon">
            !
          </span>
          Some figures are incomplete: part of the query failed.
        </p>
      ) : null}
      {body}
    </section>
  )
}

// ---------- Overview ----------

export function OverviewTiles({ result }: { result: AnalyticsResult<Overview> | null }) {
  if (!result || result.status !== 'ok' || !result.data) return null
  const { current, pageViewSeries, previous, sessionSeries } = result.data
  const tiles = [
    { delta: change(current.pageViews, previous.pageViews), label: 'Page views', series: pageViewSeries.map((p) => p.value), value: formatCount(current.pageViews) },
    { delta: change(current.sessions, previous.sessions), label: 'Sessions', series: sessionSeries.map((p) => p.value), value: formatCount(current.sessions) },
    { delta: change(current.articleViews, previous.articleViews), label: 'Article views', series: null, value: formatCount(current.articleViews) },
    {
      delta: current.avgEngagedSeconds !== null && previous.avgEngagedSeconds ? change(current.avgEngagedSeconds, previous.avgEngagedSeconds) : null,
      label: 'Avg. reading time',
      series: null,
      value: formatDuration(current.avgEngagedSeconds),
    },
  ]
  return (
    <ul aria-label="Overview" className="ooo-an-tiles" data-widget="overview">
      {tiles.map((tile) => (
        <li className="ooo-an-tile" key={tile.label}>
          <span className="ooo-an-tile__label">{tile.label}</span>
          <span className="ooo-an-tile__value">{tile.value}</span>
          <span className="ooo-an-tile__delta">
            <Delta value={tile.delta} /> <span className="ooo-an-muted">vs previous period</span>
          </span>
          {tile.series ? <Sparkline label={`${tile.label} per day`} values={tile.series} /> : null}
        </li>
      ))}
    </ul>
  )
}

// ---------- 1. Content performance ----------

export function renderTopContent(data: TopContent) {
  const max = data.items[0]?.views || 1
  return (
    <table className="ooo-an-table">
      <caption className="ooo-an-sr">Most viewed articles</caption>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">Article</th>
          <th className="ooo-an-num" scope="col">
            Views
          </th>
          <th className="ooo-an-num ooo-an-hide-sm" scope="col">
            Sessions
          </th>
          <th className="ooo-an-num ooo-an-hide-sm" scope="col">
            Avg. time
          </th>
        </tr>
      </thead>
      <tbody>
        {data.items.map((item, i) => (
          <tr key={item.content.id}>
            <td className="ooo-an-rank">{i + 1}</td>
            <td>
              <ContentLink content={item.content} />
              <Bar fraction={item.views / max} />
            </td>
            <td className="ooo-an-num">
              <strong>{formatCount(item.views)}</strong>
              <span className="ooo-an-muted ooo-an-block">{formatPercent(item.share)}</span>
            </td>
            <td className="ooo-an-num ooo-an-hide-sm">{formatCount(item.sessions)}</td>
            <td className="ooo-an-num ooo-an-hide-sm">{formatDuration(item.avgEngagedSeconds)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ---------- 3. Trending ----------

export function renderTrending(data: Trending) {
  return (
    <>
      <ol className="ooo-an-list">
        {data.items.map((item) => (
          <li className="ooo-an-list__row" key={item.content.id}>
            <ContentLink content={item.content} />
            <span className="ooo-an-list__aside">
              <Delta value={item.growth} />
              <span className="ooo-an-muted">
                {formatCount(item.previousViews)} → {formatCount(item.views)}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <p className="ooo-an-foot">Views vs the previous period of equal length; at least {data.minViews} views.</p>
    </>
  )
}

// ---------- 4. Engagement ----------

export function renderEngagement(data: Engagement) {
  const stats = [
    { label: 'Avg. reading time', value: formatDuration(data.avgEngagedSeconds) },
    { label: 'Median', value: formatDuration(data.medianEngagedSeconds) },
    { label: 'Avg. scroll depth', value: data.avgScrollDepth === null ? '–' : `${Math.round(data.avgScrollDepth)}%` },
    { label: 'Read-through (75%)', value: formatPercent(data.readThroughRate) },
  ]
  return (
    <>
      <dl className="ooo-an-stats">
        {stats.map((s) => (
          <div key={s.label}>
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="ooo-an-sub">Scroll depth reached</h3>
      <BarList
        caption="Share of article views reaching each scroll depth"
        rows={([25, 50, 75, 100] as const).map((m) => ({
          fraction: data.milestones[m],
          key: String(m),
          label: `${m}%`,
          value: formatPercent(data.milestones[m]),
        }))}
      />
      {data.items.length ? (
        <>
          <h3 className="ooo-an-sub">Most absorbing articles</h3>
          <ol className="ooo-an-list">
            {data.items.slice(0, 5).map((item) => (
              <li className="ooo-an-list__row" key={item.content.id}>
                <ContentLink content={item.content} />
                <span className="ooo-an-list__aside ooo-an-muted">
                  {formatDuration(item.avgEngagedSeconds)} · {item.avgScrollDepth}%
                </span>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </>
  )
}

// ---------- 5. Popular categories ----------

export function renderCategories(data: PopularCategories) {
  const max = data.items[0]?.views || 1
  return (
    <BarList
      caption="Article views by category"
      rows={data.items.map((item) => ({
        fraction: item.views / max,
        key: item.category.slug,
        label: item.category.name,
        meta: `${formatPercent(item.share)} of views · ${formatDuration(item.avgEngagedSeconds)} avg.`,
        value: formatCount(item.views),
      }))}
    />
  )
}

// ---------- 8. User interests ----------

export function renderInterests(data: UserInterests) {
  const group = (title: string, items: UserInterests['categories']) =>
    items.length ? (
      <>
        <h3 className="ooo-an-sub">{title}</h3>
        <BarList
          caption={`Reader interest by ${title.toLowerCase()}`}
          rows={items.map((item) => ({
            fraction: item.relative,
            key: `${item.kind}-${item.term.slug}`,
            label: item.term.name,
            meta: `${formatCount(item.sessions)} sessions · ${formatCount(item.views)} views`,
            value: `${Math.round(item.relative * 100)}`,
          }))}
        />
      </>
    ) : null
  return (
    <>
      {group('Categories', data.categories)}
      {group('Tags', data.tags.slice(0, 6))}
      <p className="ooo-an-foot">Index of attention (minutes read, weighted by scroll depth); 100 = top topic.</p>
    </>
  )
}

// ---------- 7. Traffic sources ----------

export function renderTrafficSources(data: TrafficSources) {
  const max = data.sources[0]?.sessions || 1
  return (
    <>
      <StackedBar
        caption="Share of sessions by source"
        parts={data.sources.map((s) => ({ key: s.source, label: sourceLabel(s.source), share: s.share }))}
      />
      <ul className="ooo-an-legend">
        {data.sources.map((s, i) => (
          <li key={s.source}>
            <span aria-hidden="true" className={`ooo-an-dot ooo-an-stack__part--${i % 6}`} />
            {sourceLabel(s.source)} <strong>{formatPercent(s.share)}</strong>
            <span className="ooo-an-muted"> · {formatCount(s.sessions)}</span>
            <Bar fraction={s.sessions / max} tone="muted" />
          </li>
        ))}
      </ul>
      {data.referrers.length ? (
        <>
          <h3 className="ooo-an-sub">Top referrers</h3>
          <ol className="ooo-an-list">
            {data.referrers.slice(0, 6).map((r) => (
              <li className="ooo-an-list__row" key={r.host}>
                <span>
                  {r.host} <span className="ooo-an-tag">{sourceLabel(r.source)}</span>
                </span>
                <span className="ooo-an-list__aside">{formatCount(r.sessions)}</span>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </>
  )
}

// ---------- 9. Traffic locations ----------

export function renderLocations(data: TrafficLocations) {
  const max = data.countries[0]?.sessions || 1
  return (
    <div className="ooo-an-split">
      <div>
        <h3 className="ooo-an-sub">Countries</h3>
        <BarList
          caption="Sessions by country"
          rows={data.countries.map((c) => ({
            fraction: c.sessions / max,
            key: c.code,
            label: (
              <>
                <abbr className="ooo-an-code" title={c.name}>
                  {c.code === 'ZZ' ? '??' : c.code}
                </abbr>{' '}
                {c.name}
              </>
            ),
            value: `${formatCount(c.sessions)} · ${formatPercent(c.share)}`,
          }))}
        />
      </div>
      <div>
        <h3 className="ooo-an-sub">Cities</h3>
        {data.cities.length ? (
          <ol className="ooo-an-list">
            {data.cities.map((c) => (
              <li className="ooo-an-list__row" key={`${c.countryCode}-${c.city}`}>
                <span>
                  {c.city} <span className="ooo-an-muted">{c.countryCode}</span>
                </span>
                <span className="ooo-an-list__aside">{formatCount(c.sessions)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="ooo-an-muted">No city data.</p>
        )}
      </div>
    </div>
  )
}

// ---------- 2. Journeys ----------

function stepLabel(step: JourneyStep, edge: string) {
  return step.node.kind === 'content' ? <ContentLink content={step.node.content} /> : <span className="ooo-an-muted">{edge}</span>
}

export function renderJourneys(data: Journeys) {
  const column = (title: string, steps: JourneyStep[], edge: string) => (
    <div className="ooo-an-journey__col">
      <h3 className="ooo-an-sub">{title}</h3>
      <BarList
        caption={title}
        rows={steps.map((step, i) => ({
          fraction: step.share,
          key: step.node.kind === 'content' ? step.node.content.id : `${step.node.kind}-${i}`,
          label: stepLabel(step, edge),
          value: formatPercent(step.share),
        }))}
      />
    </div>
  )
  return (
    <>
      {data.focus ? (
        <div className="ooo-an-journey">
          {column('Read before', data.before, 'Started with this article')}
          <div className="ooo-an-journey__focus">
            <span className="ooo-an-muted">Focus article</span>
            <ContentLink content={data.focus} />
            <span className="ooo-an-muted">{formatCount(data.focusViews)} views</span>
          </div>
          {column('Read next', data.after, 'Left after this article')}
        </div>
      ) : null}
      {data.transitions.length ? (
        <>
          <h3 className="ooo-an-sub">Most common next reads</h3>
          <ol className="ooo-an-list">
            {data.transitions.slice(0, 6).map((t) => (
              <li className="ooo-an-list__row" key={`${t.from.id}-${t.to.id}`}>
                <span className="ooo-an-pair">
                  <ContentLink content={t.from} />
                  <span className="ooo-an-pair__second ooo-an-pair__second--then">
                    <span className="ooo-an-sr">then </span>
                    <ContentLink content={t.to} />
                  </span>
                </span>
                <span className="ooo-an-list__aside">{formatCount(t.count)}</span>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </>
  )
}

// ---------- 6. Related ----------

export function renderRelated(data: RelatedContent) {
  if (data.focus) {
    return (
      <>
        <p className="ooo-an-muted">
          Readers of <strong>{data.focus.title}</strong> also read:
        </p>
        <ol className="ooo-an-list">
          {data.items.map((item) => (
            <li className="ooo-an-list__row" key={item.content.id}>
              <ContentLink content={item.content} />
              <span className="ooo-an-list__aside ooo-an-muted">
                {formatCount(item.coSessions)} sessions · {formatPercent(item.jaccard)} overlap · lift {item.lift}
              </span>
            </li>
          ))}
        </ol>
      </>
    )
  }
  return (
    <ol className="ooo-an-list">
      {data.pairs.map((pair) => (
        <li className="ooo-an-list__row" key={`${pair.a.id}-${pair.b.id}`}>
          <span className="ooo-an-pair">
            <ContentLink content={pair.a} />
            <span className="ooo-an-pair__second ooo-an-pair__second--and">
              <span className="ooo-an-sr">and </span>
              <ContentLink content={pair.b} />
            </span>
          </span>
          <span className="ooo-an-list__aside ooo-an-muted">
            {formatCount(pair.coSessions)} · {formatPercent(pair.jaccard)}
          </span>
        </li>
      ))}
    </ol>
  )
}

// ---------- Custom ads ----------

function AdNumbers({ stats }: { stats: AdStats }) {
  return (
    <>
      <td className="ooo-an-num">
        <strong>{formatCount(stats.impressions)}</strong>
      </td>
      <td className="ooo-an-num">{formatCount(stats.clicks)}</td>
      <td className="ooo-an-num">{formatPercent(stats.ctr, 2)}</td>
      <td className="ooo-an-num ooo-an-hide-sm">{formatCount(stats.videoStarts)}</td>
      <td className="ooo-an-num ooo-an-hide-sm">{formatCount(stats.videoCompletions)}</td>
      <td className="ooo-an-num ooo-an-hide-sm">{formatPercent(stats.completionRate)}</td>
    </>
  )
}

function AdHeadings({ first }: { first: string }) {
  return (
    <thead>
      <tr>
        <th scope="col">{first}</th>
        <th className="ooo-an-num" scope="col">
          Impressions
        </th>
        <th className="ooo-an-num" scope="col">
          Clicks
        </th>
        <th className="ooo-an-num" scope="col">
          CTR
        </th>
        <th className="ooo-an-num ooo-an-hide-sm" scope="col">
          Video starts
        </th>
        <th className="ooo-an-num ooo-an-hide-sm" scope="col">
          Completions
        </th>
        <th className="ooo-an-num ooo-an-hide-sm" scope="col">
          Completion rate
        </th>
      </tr>
    </thead>
  )
}

const REGION_LABELS: Record<string, string> = {
  afterContent: 'After content',
  block: 'Ad block',
  inread: 'In article',
  interstitial: 'Interstitial',
  sidebar: 'Sidebar',
  stickyFooter: 'Sticky footer',
  top: 'Top',
}

export function renderAdPerformance(data: AdPerformance) {
  return (
    <div className="ooo-an-ads" data-testid="ad-performance">
      <p className="ooo-an-ads__totals">
        <strong>{formatCount(data.totals.impressions)}</strong> impressions · <strong>{formatCount(data.totals.clicks)}</strong> clicks ·{' '}
        <strong>{formatPercent(data.totals.ctr, 2)}</strong> CTR
      </p>
      <Sparkline label="Ad impressions per day" values={data.impressionSeries.map((p) => p.value)} />
      <Sparkline label="Ad clicks per day" values={data.clickSeries.map((p) => p.value)} />
      <table className="ooo-an-table ooo-an-table--ads">
        <caption className="ooo-an-sr">Custom ads by creative</caption>
        <AdHeadings first="Creative" />
        <tbody>
          {data.creatives.map((item) => (
            <tr key={item.creative.id}>
              <td>
                {item.creative.adminUrl ? (
                  <a className="ooo-an-content__title" href={item.creative.adminUrl}>
                    {item.creative.name}
                  </a>
                ) : (
                  <span className="ooo-an-content__title">{item.creative.name}</span>
                )}
                <span className="ooo-an-muted ooo-an-block">
                  {item.mediaType === 'video' ? 'Video' : 'Image'}
                  {item.creative.deleted ? ' · deleted' : ''}
                </span>
              </td>
              <AdNumbers stats={item} />
            </tr>
          ))}
        </tbody>
      </table>
      {data.placements.length ? (
        <table className="ooo-an-table ooo-an-table--ads">
          <caption className="ooo-an-sr">Custom ads by placement</caption>
          <AdHeadings first="Placement" />
          <tbody>
            {data.placements.map((item) => (
              <tr key={`${item.placementKey}|${item.slotType}|${item.region}`}>
                <td>
                  <span className="ooo-an-content__title">{REGION_LABELS[item.region] ?? item.region}</span>
                  <span className="ooo-an-muted ooo-an-block">
                    {item.slotType} · {item.placementKey}
                  </span>
                </td>
                <AdNumbers stats={item} />
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  )
}

export const isEmpty = {
  adPerformance: (d: AdPerformance) => d.creatives.length === 0 && d.totals.impressions === 0,
  categories: (d: PopularCategories) => d.items.length === 0,
  engagement: (d: Engagement) => d.engagedViews === 0 && d.avgEngagedSeconds === null,
  interests: (d: UserInterests) => d.categories.length === 0 && d.tags.length === 0,
  journeys: (d: Journeys) => !d.focus && d.transitions.length === 0,
  locations: (d: TrafficLocations) => d.countries.length === 0,
  related: (d: RelatedContent) => d.items.length === 0 && d.pairs.length === 0,
  topContent: (d: TopContent) => d.items.length === 0,
  trafficSources: (d: TrafficSources) => d.sources.length === 0,
  trending: (d: Trending) => d.items.length === 0,
}

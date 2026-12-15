# Analytics

Core feature (every theme gets it, no theme changes): the public site collects privacy-respecting reading
analytics, and the Payload admin shows them in **Analytics** (`/admin/analytics`) plus a compact card on
the Dashboard. PostHog is the first backend, but nothing outside `src/analytics/providers/posthog/` knows
that: the admin and every server module talk to our own analytics service.

- [Architecture](#architecture)
- [Event vocabulary (collection)](#event-vocabulary-collection)
- [Domain model and provider interface (reporting)](#domain-model-and-provider-interface-reporting)
- [Widgets and metric definitions](#widgets-and-metric-definitions)
- [Providers: none, demo, posthog, composite](#providers)
- [Adding or composing a provider](#adding-or-composing-a-provider)
- [Configuration (env)](#configuration-env)
- [Privacy and consent](#privacy-and-consent)
- [Caching](#caching)
- [Theme contract](#theme-contract)
- [Troubleshooting](#troubleshooting)
- [Decisions and rationale](#decisions-and-rationale)
- [Files](#files)

## Architecture

```
 Browser (anonymous visitor, not DNT/GPC, not logged in, not draft/preview)
 ┌───────────────────────────────────────────────────────────────────────────┐
 │ AnalyticsRoot (layout, core)          TrackArticle (post route, core)     │
 │   page_viewed on every route            article_viewed, engaged time,     │
 │            \                            scroll depth 25/50/75/100         │
 │             └──── tracker.ts (lazy chunk): queue → batch → fetch/sendBeacon│
 └──────────────────────────────────┬────────────────────────────────────────┘
                                    │  POST /next/events  (first party, our schema)
 ┌──────────────────────────────────▼────────────────────────────────────────┐
 │ collect route: origin check, size/count limits, rate limit, bot/DNT/GPC/  │
 │ logged-in/draft drop, validate + sanitise (events.ts), enrich             │
 │ (traffic source, device, client IP for GeoIP only)                        │
 │                 └──► AnalyticsCollector.capture(events, context)          │
 └──────────────────────────────────┬────────────────────────────────────────┘
                                    │
        ┌───────────────────────────┼─────────────────────────────┐
        ▼                           ▼                             ▼
   noop (none/demo)        posthog adapter: maps our        future: own engine,
                           events → /batch/ (+$ip, no       warehouse, queue …
                           person profiles)                 (composite fan-out)

 Admin (administrator/editor only)
 ┌───────────────────────────────────────────────────────────────────────────┐
 │ /admin/analytics view + Dashboard card (server components)                │
 │   → service.ts  runWidget(kind, query): access check, envelope, cache     │
 │     (unstable_cache 5 min, tag "analytics"), per-widget error isolation,  │
 │     content enrichment (current title, admin + public URL via Payload)    │
 │   → AnalyticsQueryProvider (domain types only)                            │
 │        demo │ noop │ posthog (HogQL via /api/projects/:id/query/) │ …     │
 └───────────────────────────────────────────────────────────────────────────┘
```

Rules (enforced by `tests/unit/analytics-architecture.spec.ts`):

- Only files under `src/analytics/providers/posthog/` may mention PostHog's SDK, its API paths, `$`-prefixed
  PostHog properties or HogQL. The admin (`src/admin/**`), the collect route and the frontend import
  `@/analytics/*` public modules only.
- The browser never talks to PostHog and never receives a key.

## Event vocabulary (collection)

Our events, versioned (`v: 1`), defined in `src/analytics/events.ts`. Another backend can ingest the same
JSON unchanged. Every event has the common envelope:

| Field | Type | Notes |
| --- | --- | --- |
| `name` | `page_viewed` \| `article_viewed` \| `article_engaged` \| `article_scroll_depth` \| `ad_impression` \| `ad_click` \| `ad_video_start` \| `ad_video_complete` | |
| `v` | `1` | schema version |
| `ts` | ISO string | client time; server clamps to ±24 h of receipt |
| `sessionId` | string (≤ 64) | random, per browser tab (see Privacy); never a user id |
| `path` | string (≤ 512) | pathname only, no query string |
| `pageType` | `article` \| `page` \| `home` \| `archive` \| `search` \| `other` | |

Event-specific properties:

| Event | Properties |
| --- | --- |
| `page_viewed` | `title`, `referrer` (full referrer URL from the client; the server keeps only the host), `previousPath` (in-site navigation), `utm` {`source`,`medium`,`campaign`,`term`,`content`} |
| `article_viewed` | `viewId`, `article` {`id`,`slug`,`title`,`categories` [{`slug`,`name`}],`tags` [{`slug`,`name`}],`author`,`publishedAt`,`readingMinutes`} |
| `article_engaged` | `viewId`, `articleId`, `seconds` (delta since the last flush), `totalSeconds`, `maxScrollDepth` (0–100) |
| `article_scroll_depth` | `viewId`, `articleId`, `depth` (25 \| 50 \| 75 \| 100) |
| `ad_impression`, `ad_click`, `ad_video_start`, `ad_video_complete` | Custom ads (see below): `creativeId`, `placementKey`, `slotType`, `region`, `mediaType` |

### Custom ad events

Added to schema v1 without a version bump (additive: older collectors ignore names they do not know).
Fired by the custom ad components (`src/ads/**`) through `trackAdEvent` in `src/analytics/client/ads.ts`;
nothing else should call the tracker for ads.

| Field | Validation |
| --- | --- |
| `creativeId` | `ad-creatives` document id: `[A-Za-z0-9_-]`, ≤ 64 (longer is dropped, not truncated) |
| `placementKey` | placement id, `block:<blockId>`, `inread:<n>` or `interstitial`: `<id>` or `<word>:<id>`, ≤ 100 |
| `slotType` | slot type name, e.g. `banner300x250`: `[A-Za-z0-9_-]`, ≤ 64 |
| `region` | `top` \| `sidebar` \| `afterContent` \| `stickyFooter` \| `interstitial` \| `inread` \| `block` |
| `mediaType` | `image` \| `video` |

Events with any invalid field are dropped (counted in `dropped`), never repaired. Ad events whose `creativeId` is not an existing `ad-creatives` id are dropped by the endpoint too (a cached list of ids, tag `ads`, refreshed every 5 minutes; no provider call). If that lookup fails, the ad events of that request are dropped and other events are kept. Two `ad_click` events from one slot within 1 s are sent once. `trackAdEvent` follows
the tracker's rules unchanged (no signed-in users, DNT/GPC, bots, drafts; consent mode honoured), queues
calls made before the lazy tracker chunk loads (at most 50, replayed with their original time and path),
never throws, and is a no-op when the tracker is not mounted. **A click is flushed immediately** with
`sendBeacon` (the link usually navigates away; the 2 s batch timer would lose it); other ad events use the
normal batch, `pagehide`/`visibilitychange` flush. PostHog properties: `ad_creative_id`,
`ad_placement_key`, `ad_slot_type`, `ad_region`, `ad_media_type` (plus the usual `$session_id`, `page_type`,
`device_type`).

Server enrichment (never trusted from the client): `trafficSource` (`direct`, `search`, `social`,
`referral`, `email`, `campaign`), `referrerHost`, `deviceType` (`desktop`, `mobile`, `tablet`),
`receivedAt`. The client IP is passed to the collector as transport context (for GeoIP) and is never part
of the event.

## Domain model and provider interface (reporting)

`src/analytics/types.ts`:

```ts
type RangePreset = '7d' | '30d' | '90d'
interface AnalyticsRange { from: string; to: string; days: number; preset: RangePreset | 'custom' }
interface AnalyticsQuery { range: AnalyticsRange; limit: number; category?: string; postId?: string }

interface AnalyticsResult<T> {
  status: 'ok' | 'not_configured' | 'error' | 'forbidden'
  data: T | null
  provider: string            // provider id, e.g. "posthog", "demo"
  generatedAt: string
  range: AnalyticsRange
  partial?: boolean           // some sub-query failed, data incomplete
  error?: { code: string; message: string; retryAfter?: number }
  setup?: string[]            // not_configured: what to set
}

interface AnalyticsQueryProvider {
  readonly id: string
  readonly label: string
  status(): ProviderStatus                         // configured? why not? setup steps
  getOverview(q): Promise<Overview>
  getTopContent(q): Promise<TopContent>
  getTrending(q): Promise<Trending>
  getEngagement(q): Promise<Engagement>
  getJourneys(q): Promise<Journeys>
  getRelatedContent(q): Promise<RelatedContent>
  getTrafficSources(q): Promise<TrafficSources>
  getPopularCategories(q): Promise<PopularCategories>
  getUserInterests(q): Promise<UserInterests>
  getTrafficLocations(q): Promise<TrafficLocations>
}

interface AnalyticsCollector {
  readonly id: string
  capture(events: CollectedEvent[], context: CollectContext): Promise<void>
}
```

Content in results is a `ContentRef` (`id`, `slug`, `title`); the service enriches it with the current
title, `adminUrl` and `publicUrl` from Payload, so a provider only needs ids.

## Widgets and metric definitions

All metrics are computed over the selected range (7, 30 or 90 days ending now; custom ranges are
supported by the service, the UI offers presets).

| # | Widget | Method | Definition |
| --- | --- | --- | --- |
| 0 | Overview tiles | `getOverview` | Page views, article views, sessions (distinct `sessionId`), average engaged time per article view; daily series for sparklines; same numbers for the previous period for deltas. Ignores the category filter |
| 1 | Content performance | `getTopContent` | Articles ranked by `article_viewed` count; also unique sessions, average engaged seconds per view, share of all article views |
| 2 | User journeys | `getJourneys` | For a focus article (picker on the card, default the most viewed): within a session, the article read immediately **before** (or "started with this article": no earlier article view in the session) and immediately **after** (or "left": no later article view), ranked by count. Only article views form the sequence (home/archive pages in between are skipped); reloading the same article is not a step. Plus the most common article→article transitions overall |
| 3 | Trending | `getTrending` | Views in the current range vs the previous range of equal length. Score = (current+1)/(previous+1); only articles with at least `max(5, days/3)` current views qualify; previous = 0 shows as "New" |
| 4 | Engagement | `getEngagement` | Engaged time = foreground, non-idle seconds (idle after 30 s without input) summed per view. Average and median per article view; scroll depth = max fraction of the article element seen (bottom of viewport past the article's top), milestone share = views reaching 25/50/75/100%; read-through = share reaching 75% |
| 5 | Popular categories | `getPopularCategories` | Article views attributed to each category of the article (an article in two categories counts for both); share of attributed views; engaged time |
| 6 | Related articles | `getRelatedContent` | Co-reading within sessions. For articles A, B: co = sessions that viewed both; Jaccard = co / (sessions(A) + sessions(B) − co); lift = co × total sessions / (sessions(A) × sessions(B)). At least 2 co-sessions. With a focus article: its best partners; without: the strongest pairs |
| 7 | Traffic sources | `getTrafficSources` | Per session, the source of its first page view: UTM medium/source first (`email`, `social`, `search`, else `campaign`), then the referrer host (known search engines, social networks, else `referral`; own host is ignored), otherwise `direct` |
| 8 | User interests | `getUserInterests` | Per category and tag: interest = Σ over article views of the term of `w`, with `w = min(engagedSeconds, 600)/60 × (0.5 + maxDepth/200)` (minutes of attention, weighted by how far people got); also sessions and views. Shown normalised to the top term |
| 9 | Traffic locations | `getTrafficLocations` | Sessions by country (ISO code + name) and by city, from the collector's GeoIP enrichment of the first event of the session |
| 10 | Ads | `getAdPerformance` | Custom ads: per creative (name and admin link joined from `ad-creatives`; a deleted creative keeps its id and is marked) and per placement (`placementKey` + `slotType` + `region`): impressions, clicks, CTR = clicks / impressions, video starts, video completions, completion rate = completions / starts (rates are `null` without a denominator); totals; daily impressions and clicks series. Sorted by impressions, at most 50 rows per table. The totals come from their own aggregate query (same window, no per-creative limit), so they stay correct when more than 200 creatives or positions have events. Ignores the category and article filters. Shown in the "Ads" card (admin/editor only; empty state "No custom ads yet") and as a compact summary on the dashboard card when there are impressions. The `demo` provider builds sample numbers from the real, enabled creatives (none: empty) |

## Providers

| `ANALYTICS_PROVIDER` | Collects | Reports |
| --- | --- | --- |
| unset / `none` (default) | no tracker is rendered | every widget shows "Analytics is not configured" with setup steps |
| `demo` | tracker runs, `/next/events` validates and discards | deterministic sample data built from the real posts and categories (stable within a day) |
| `posthog` | events forwarded to PostHog `/batch/` | HogQL through the Query API |

PostHog adapter details:

- Capture: `POST {POSTHOG_HOST}/batch/` with the project API key. Event names stay ours; properties are
  flattened (`article_id`, `article_categories` …) and PostHog's own fields are added: `$session_id`,
  `$current_url`, `$pathname`, `$referrer`, `$referring_domain`, `$process_person_profile: false`
  (anonymous, no person profiles), `$ip` (only when the client IP is known; otherwise `$geoip_disable:
  true` so the server's location is never attributed), `$lib: "site-collect"`. `distinct_id` = the
  session id. 5 s timeout, failures are logged and dropped (collection must never break a page).
- Query: `POST {POSTHOG_API_HOST}/api/projects/{POSTHOG_PROJECT_ID}/query/` with `Authorization: Bearer
  {POSTHOG_PERSONAL_API_KEY}` (scope *Query: read*), body `{ query: { kind: "HogQLQuery", query }, name }`.
  Every query has a time bound, an explicit `LIMIT` and a 15 s client timeout. 429 → `rate_limited` error
  with `Retry-After`; 401/403 → `auth`; 5xx/network → `unavailable`. Values are inlined only after
  validation (ISO dates, integer limits, slug/id character classes) and string literals are escaped.
- Rate limits (PostHog): 240/min, 2400/h, 3 concurrent. A full dashboard is 10 queries, cached 5 min.

## Adding or composing a provider

1. Create `src/analytics/providers/<name>.ts` implementing `AnalyticsQueryProvider` and/or
   `AnalyticsCollector` (domain types only; keep vendor code inside that folder).
2. Register a factory in `src/analytics/registry.ts` (`PROVIDERS`).
3. Add it to the contract test list in `tests/unit/analytics-providers.spec.ts`; the shared contract
   checks shapes, limits and filters for every provider.

Composition: `composeProviders({ collectors, query, overrides })` from `src/analytics/providers/composite.ts`
fans collection out to several collectors (each isolated) and routes each query method to a provider, e.g.
keep PostHog for traffic and serve `getRelatedContent` from an in-house recommendation engine:

```ts
composeProviders({
  collectors: [posthog, inHouse],
  query: posthog,
  overrides: { getRelatedContent: inHouse, getUserInterests: inHouse },
})
```

`ANALYTICS_PROVIDER` accepts a comma list (`posthog,inhouse`): the first answers queries, all collect.

## Configuration (env)

| Variable | Side | Default | Purpose |
| --- | --- | --- | --- |
| `ANALYTICS_PROVIDER` | server | `none` | `none`, `demo`, `posthog` (comma list composes, see above) |
| `ANALYTICS_COLLECT` | server | `true` when a provider is set | `false` keeps the dashboard but renders no tracker |
| `ANALYTICS_CONSENT` | server | `cookieless` | `cookieless`, `memory` or `consent` (see Privacy) |
| `ANALYTICS_RESPECT_DNT` | server | `true` | honour `DNT: 1` (GPC is always honoured) |
| `POSTHOG_HOST` | server | `https://eu.i.posthog.com` | ingestion host (`https://us.i.posthog.com`, or self-hosted URL) |
| `POSTHOG_API_HOST` | server | derived (`eu.i.posthog.com` → `eu.posthog.com`; self-hosted: same as host) | app/API host for queries |
| `POSTHOG_PROJECT_API_KEY` | server | | project key `phc_…` (capture). `NEXT_PUBLIC_POSTHOG_KEY` is accepted as an alias |
| `POSTHOG_PROJECT_ID` | server | | numeric project id (queries) |
| `POSTHOG_PERSONAL_API_KEY` | server, secret | | personal key `phx_…` with *Query: read* only (queries) |
| `TRUST_PROXY_HEADERS` / `TRUST_PROXY_HOPS` | server | off | needed for GeoIP: the client IP comes from your reverse proxy (see `docs/security.md`) |

Nothing analytics-related is `NEXT_PUBLIC_*`: the tracker gets its settings as props from the server.

### Preview the dashboard with demo data

```bash
# .env
ANALYTICS_PROVIDER=demo
```

Restart the dev server (env is read at boot): `pkill -f 'next dev'; npm run dev`. Open
`/admin/analytics` as an administrator or editor. Demo data is generated from your posts and categories;
no network, nothing stored.

### Connect PostHog

1. PostHog → Project settings: copy the project API key (`phc_…`) and project id; note the region (US/EU).
2. Personal settings → Personal API keys → create one with only *Query: read* for this project.
3. Recommended project settings: GeoIP enrichment on (default) and "Discard client IP data" on, so only the
   derived location is kept (check after a few events that `$geoip_country_code` is still filled in your
   PostHog version). Autocapture and session replay are irrelevant: posthog-js is not used.
4. `.env`: `ANALYTICS_PROVIDER=posthog`, `POSTHOG_HOST`, `POSTHOG_PROJECT_API_KEY`, `POSTHOG_PROJECT_ID`,
   `POSTHOG_PERSONAL_API_KEY`; behind a proxy also `TRUST_PROXY_HEADERS=true`. Restart.

## Privacy and consent

- **Not tracked:** signed-in users (any role; the tracker is not rendered and the endpoint drops requests
  with a Payload auth cookie), draft/preview mode, `DNT: 1` (unless `ANALYTICS_RESPECT_DNT=false`), Global
  Privacy Control (`Sec-GPC: 1` / `navigator.globalPrivacyControl`), known bots and headless browsers.
- **No cookies, no persistent identifier, no PII.** Default `cookieless`: the session id is random and kept
  in `sessionStorage` (one tab, gone when the tab closes, rotated after 30 min of inactivity); no
  `localStorage`, no cookies, no fingerprinting, no user ids. `memory`: the id lives only in JS memory (a
  full reload starts a new session; journeys get shorter). `consent`: nothing is sent until the site calls
  `window.siteAnalytics.consent(true)` (or dispatches `site-analytics:consent` with `{ detail: true }`)
  from its consent banner; the choice is kept for the tab only.
- Referrers are reduced to their host server-side; query strings are never collected (UTM values are
  extracted from the landing URL, capped and lowercased). Titles and slugs are public content.
- **IP addresses:** the server forwards the visitor IP to the collector only for GeoIP (country/city) and
  only when it is reliably known (`TRUST_PROXY_HEADERS`). It is never stored by us. Enable "Discard client
  IP data" in PostHog so only the derived location is kept.
- GDPR: cookieless, anonymous, aggregate audience measurement on first party infrastructure is the pattern
  most EU regulators treat as exempt from consent (e.g. CNIL's audience-measurement exemption), but the
  `sessionStorage` id is still "storage on the terminal": sites that want zero-risk should use `memory` or
  `consent`. This is a legal call for the site owner; see the open questions in the handoff report.

- **Custom ad counts** are first-party and follow the rules above, so they run lower than ad-server
  numbers (signed-in users, DNT/GPC visitors, bots, previews and unconsented visitors are not counted).
  Ad events carry only public ids and enums (creative, placement, slot type, region, media type): no
  personal data, no click-through URL, no visitor identifier beyond the per-tab session id.

## Caching

Report data goes through `unstable_cache` (key = provider id + method + query; `revalidate: 300`; tags
`analytics` and `analytics:<method>`). Errors are not cached (the cached function throws, the service turns
it into an error envelope). The **Refresh** button on `/admin/analytics` (admin/editor) revalidates the
`analytics` tag. Like every cache here, it survives dev-server restarts (`.next/dev/cache/fetch-cache`).

## Theme contract

Themes need no changes. Core mounts the tracker in the root layout and `TrackArticle` on the post route.
Scroll depth is measured against the first match of: `[data-analytics-article]`, `main article`,
`article`, `main`, `body`. A theme whose single template does not use `<article>` (or nests other
articles before the post) can add `data-analytics-article` to the post's root element.

## Troubleshooting

- Widgets say "not configured": `ANALYTICS_PROVIDER` is unset or the PostHog query variables are missing
  (the card lists which). Restart after editing `.env`.
- "Rate limited": PostHog's query budget is exhausted; cached results still show; wait for `Retry-After`.
- No events: you are logged in, in preview, or your browser sends DNT/GPC. Check the network tab for
  `POST /next/events` (204) in a private window.
- Countries are empty: the server does not know the client IP; set `TRUST_PROXY_HEADERS=true` behind a
  proxy. Locally there is no geo (127.0.0.1).
- Stale numbers: data is cached 5 minutes; use Refresh.

## Decisions and rationale

1. **First-party endpoint, not posthog-js.** Ad blockers block PostHog's hosts and script, so a proxy is
   needed anyway; owning the endpoint means our schema is the contract (a second backend is a collector,
   not a rewrite), validation/rate limiting/bot and privacy filtering happen in one place, no third-party
   script or cookie in the page, and the tracker is a small chunk loaded after hydration (nothing in the initial bundle but two
   tiny mount components). Cost: no autocapture/session
   replay (not wanted) and GeoIP depends on the server knowing the client IP.
2. **Cookieless by default**, configurable to `memory` or `consent`; no person profiles.
3. **No schema change.** Configuration is env; analytics data stays in the provider.
4. **Session = tab session id** (30 min inactivity), used for journeys, related and sources.
5. **Endpoint at `/next/events`**, next to the other Next-side endpoints (`/next/preview`, …), outside
   Payload's `/api` (which treats cookie auth and CSRF differently) and with a neutral name.
6. **Not tracking any logged-in user**, not only admins/editors: simpler and safer for a small team blog.
7. **Demo data treats every article as live for the whole range** (a young site would otherwise show only
   "New" in Trending); a recent publish date adds a launch bump. Numbers are deterministic per day.
8. **Admin placement:** a dedicated view (`/admin/analytics`, registered like Themes) plus a compact card on
   the Dashboard; the sidebar entry is a `beforeNavLinks` component (no global, so no schema change) shown to
   administrators and editors only. No per-post panel in the edit view yet (cheap to add later through the
   same service with `postId`).
9. **No chart library.** Bars are CSS, sparklines are inline SVG (`src/admin/analytics/charts.tsx`), every
   chart has a text equivalent; colours come from the admin's CSS variables with a light/dark accent.
10. **Headless browsers count as bots** at the endpoint (dropped with 204), so automated test runs never
    pollute real analytics.

## Files

| Path | Role |
| --- | --- |
| `src/analytics/types.ts` | Domain model, result envelope, provider/collector interfaces, `WIDGET_METHODS` |
| `src/analytics/events.ts` | Event vocabulary v1, limits, `sanitizeEvent` / `sanitizeBatch` |
| `src/analytics/traffic.ts` | Traffic-source classification, device type, bot filter |
| `src/analytics/range.ts` | Ranges (presets, custom, previous period), safe query builder |
| `src/analytics/config.ts` | Env parsing (`ANALYTICS_*`), tracker config |
| `src/analytics/content.ts` | Content directory (Payload), URL helpers, ref enrichment |
| `src/analytics/article.ts` | Article metadata for the tracker |
| `src/analytics/service.ts` | Service: access check, envelope, caching hook, error isolation, enrichment |
| `src/analytics/server.ts` | Per-request service, process collector, Next cache runner, refresh |
| `src/analytics/registry.ts` | Provider factories and composition by env |
| `src/analytics/collect.ts` | Ingestion logic (origin, privacy drops, limits, rate limit, enrichment) |
| `src/analytics/empty.ts`, `countries.ts` | Empty results and trending floor; country names |
| `src/analytics/providers/noop.ts`, `demo.ts`, `composite.ts` | `none`, `demo`, composition |
| `src/analytics/providers/posthog/` | The PostHog adapter: `config`, `http` (Query API, batch, limiter), `hogql` (builders), `mapping` (events), `index` (provider) |
| `src/analytics/client/tracker.ts` | Browser tracker (lazy chunk) |
| `src/analytics/client/ads.ts` | `trackAdEvent` for the custom ad components (contract in the file header) |
| `src/analytics/client/AnalyticsRoot.tsx`, `TrackArticle.tsx`, `bridge.ts` | Core mounts and the bridge between them |
| `src/app/(frontend)/next/events/route.ts` | `POST /next/events` |
| `src/app/(frontend)/layout.tsx`, `posts/[slug]/page.tsx` | Mount points (anonymous, non-draft only) |
| `src/admin/analytics/` | Admin view, panel, widgets, charts, format, data loader, refresh action, nav link, dashboard card |
| `src/app/(payload)/custom.scss` | `.ooo-an-*` styles (light and dark) |
| `tests/unit/analytics-*.spec.ts(x)`, `tests/int/analytics-admin.int.spec.tsx`, `tests/helpers/analytics.ts` | Tests, PostHog fixtures, architecture guard |


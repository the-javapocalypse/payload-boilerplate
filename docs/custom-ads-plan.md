# Custom ads (uploaded images and videos) – implementation plan

Branch: `feature/ads` (on top of the Google Ad Manager work, PR #3). Builds on `docs/ads-plan.md` and `docs/ads.md`.

Goal: editors upload image or video ads in the CMS and choose, per ad position, whether it shows **Google** (GAM, as today) or **Custom** (our uploads). Custom ads are measured with the site's own analytics pipeline (PostHog), and reported in an Ads panel in the admin Analytics dashboard.

## Decisions (agreed)

| Topic | Decision |
|---|---|
| Selection | Pool with rotation and schedule. Creatives have start/end dates, a weight and an on/off switch. A custom position lists one or more creatives; each page view picks one live creative by weight. None live → the slot stays empty (collapsed). |
| Where | Ad placements and the Ad slot block (Google/Custom toggle on each), the automatic in-article ads (one toggle and pool for all in-article slots), and the interstitial. Not the skin. No "custom as fallback when Google is empty". |
| Video | Muted, looping, inline autoplay only while on screen (pauses off screen), poster image, unmute button, whole ad clickable. |
| Reporting | Viewable impressions (≥50% visible for ≥1 s), clicks, CTR, video starts and completions, per creative and per placement, in an Ads panel of the admin Analytics dashboard; the same events land in PostHog. |

## How it works (overview)

```
Admin                                   Server render                         Browser
Ad creatives (image|video, link,        loadAds(): settings, slot types,      <CustomAd> (client):
  dates, weight, fits slot types)  ──►    placements + live-able creatives ─►   pick 1 live creative by weight
Placement / Ad slot block /             region or block → <CustomAdSlot>        render <a><img|video></a>
  in-article / interstitial:              (sized box + JSON pool)              viewability → ad_impression
  source = google | custom                                                     click → ad_click, video events
                                                                               ─► tracker → /next/events → PostHog
```

The pick happens in the browser, not on the server: page HTML and the ad data are cached, so a server-side pick would freeze one creative per cache entry and would not respect start/end times between cache clears. The server sends the small pool (ids, media URLs, link, dates, weight); the client filters by the current time and picks. Space is reserved from the slot type's min sizes, so there is no layout shift.

## Phase 1 – Schema and uploads (payload-schema rules)

1. **Media accepts video.** Add `upload.mimeTypes: ['image/*', 'video/mp4', 'video/webm']` to `media` (check nothing relies on images only; `imageSizes` are skipped for video by Payload). Keep `alt` required.
   - **Large uploads on Vercel:** request bodies are capped at 4.5 MB, so videos must go straight to S3. Turn on `clientUploads: true` in the `s3Storage` plugin (browser uploads with a presigned URL). Document the S3 bucket CORS rule this needs (PUT from the site origin) in `docs/operations.md`. Local disk (no `S3_BUCKET`) is unaffected.
   - Max upload size: config `upload.limits.fileSize` = 50 MB (images and videos), stated in the Media description.
2. **New collection `ad-creatives`** (group Ads, label "Custom ads"; read public, write admin only, like the other ad configs):
   - `name` text required; `enabled` checkbox (true).
   - `media` upload → `media`, required, `filterOptions` mime type image/* or video/*. `mobileMedia` upload, optional (used under 992px, same breakpoint as GAM).
   - `poster` upload → `media` (images only), shown for video before it plays; required when `media` is a video (validate).
   - `clickUrl` text required, http(s) only (validate); `openInNewTab` checkbox (true).
   - `altText` text (required for images; falls back to the media alt).
   - `label` text, default "Advertisement" (shown small above the ad; may be "Sponsored by …").
   - `startAt`, `endAt` date (with time), optional; validate `endAt > startAt`.
   - `weight` number, default 1, min 1, max 100.
   - `slotTypes` relationship hasMany → `ad-slot-types`, required: which formats this creative fits (e.g. banner300x250). Used to filter choices and to validate.
   - Admin list columns: name, enabled, slotTypes, startAt, endAt; a thumbnail cell if cheap.
3. **Source toggle**, all default `google` so existing data is unchanged:
   - `ad-placements`: `source` radio `google | custom`; `creatives` relationship hasMany → `ad-creatives`, shown and required when custom, `filterOptions` limited to creatives whose `slotTypes` contain the placement's slot type. Custom is not allowed for region `skin` (validate).
   - `adSlot` block: same `source` + `creatives`.
   - `ad-settings.inread`: `source` + `creatives` (filter: creatives fitting any `inread*` slot type).
   - `ad-settings.interstitial`: `source` + `creatives` (filter: fitting `banner750x450`).
4. **GAM path becomes optional.** Today `loadAds()` returns null without a GAM path. New rule (implemented in phase 2, described here so the admin text matches): ads are on when `enabled`; Google positions also need `gptPath`. Update the `enabled` / `gptPath` descriptions.
5. `generate:types`, importmap, tsc, lint; int tests: validation (video needs poster, http(s) link, endAt after startAt, skin rejects custom, creative must fit slot type), access (editor cannot write creatives), mime filter. No seed data for creatives.

## Phase 2 – Analytics events and Ads panel (owns `src/analytics/**`, `src/admin/analytics/**`)

Done before rendering so phase 3 can call a finished API.

1. **Events** in `src/analytics/events.ts` (schema stays v1, additive): `ad_impression`, `ad_click`, `ad_video_start`, `ad_video_complete`. Shared fields: `creativeId`, `placementKey` (placement id, `block:<block id>`, `inread:<n>` or `interstitial`), `slotType`, `region`, `mediaType` (`image|video`), plus the base fields (path, pageType, sessionId, ts). Add to `EVENT_NAMES`, the `ClientEvent` union, `sanitizeBatch` validation (ids via the existing id rules, enums checked), and the limits.
2. **Client API** `src/analytics/client/ads.ts`: `trackAdEvent(input)` that goes through `withTracker` (queued until the tracker chunk loads). It must follow the tracker's existing rules unchanged: not for signed-in users, DNT/GPC, bots or draft; consent mode respected; `sendBeacon` on page hide so clicks that navigate away are not lost. If analytics is off, it does nothing.
3. **PostHog**: map the four events in `providers/posthog/mapping.ts` (event names `ad_impression` etc., properties as above). Collectors other than PostHog (demo, noop) accept them.
4. **New widget `adPerformance`** in `WidgetDataMap` / `WIDGET_METHODS`: per creative (name joined from `ad-creatives`, like articles are enriched) and per placement: impressions, clicks, CTR, video starts, video completions, completion rate; plus a daily impressions/clicks series. Implement in the PostHog provider (HogQL, same style as existing widgets), in the demo provider (deterministic sample data from the real creatives) and noop. Cached under the existing `analytics` tag.
5. **Admin "Ads" panel** in the Analytics view (and a compact card on the dashboard if the pattern exists): table sorted by impressions, date range from the existing picker, empty state "No custom ads yet". Admin/editor only, like the rest of analytics.
6. Keep `tests/unit/analytics-architecture.spec.ts` green (PostHog only inside `providers/posthog`). Unit tests: sanitize (bad ids, wrong enums dropped), mapping, demo data shape, HogQL query building, panel render.

## Phase 3 – Rendering (owns `src/ads/**`, theme CSS hooks)

1. **Loader** (`src/ads/data.ts`): returns data when `enabled`, even without `gptPath`; adds `googleEnabled = Boolean(gptPath)`. Loads `ad-creatives` that are enabled and not already ended (depth 1 for media/poster), keyed by id. Google placements and Google `adSlot` blocks render nothing when `googleEnabled` is false; gpt.js and the Consent Mode bootstrap are output only when `googleEnabled` (and a Google position exists on the page, if cheap to know; otherwise when `googleEnabled`). `ad-creatives` changes clear the `ads` cache tag (`cacheRevalidation.ts`).
2. **Serializable pool** per custom position: `{ id, name, media: {url, mimeType, width, height, srcset?}, mobileMedia?, poster?, clickUrl, openInNewTab, alt, label, startAt, endAt, weight }`. Use media size variants for images (`srcset` from thumbnail/medium/large) and the original file for video.
3. **Markup** – `CustomAdSlot` (server) renders the same wrapper as Google slots so placement CSS, the rail and device rules apply: `<div class="code-block code-block-<index> ads-role-<role> ads-source-custom"><div class="customAd" data-adtype data-index data-device ...>` + the client `<CustomAd pool=… />`. Not `.googleAds`, so `AdManager` never touches it. In-article custom slots keep the `.ps-rl` wrapper.
4. **`CustomAd` (client)**:
   - Picks one creative: filter by `startAt <= now < endAt` (browser clock), then weighted random. Nothing live → render nothing and collapse the wrapper (no reserved space).
   - Renders the small label, then `<a href rel="sponsored noopener" target=…>` around `<img>` (srcset/sizes, `loading="lazy"` unless the slot type is `immediate`) or `<video muted playsinline loop preload="metadata" poster>`, with `<source>` for the file and the mobile file chosen by `matchMedia('(min-width: 992px)')`.
   - Video: IntersectionObserver plays at ≥50% visible, pauses below; unmute/mute button (does not trigger the link); respects `prefers-reduced-motion` (no autoplay, show poster with a play button).
   - Events (through `trackAdEvent`): `ad_impression` once per creative per page view after ≥50% visible for ≥1 s continuously; `ad_click` on link activation; `ad_video_start` on first play; `ad_video_complete` the first time playback reaches 95% of the duration (the video loops, so `ended` never fires).
   - Client navigation: remount per route (key on pathname) so a new pick and new impressions happen per page view.
   - Draft mode: render the picked creative (so editors see it) and send no events.
5. **Positions**:
   - Placements: `resolvePageAds` renders `CustomAdSlot` for `source: custom` placements in every region except skin.
   - Ad slot block: base `AdSlot` block renderer branches on `source`.
   - In-article: `injectInread` unchanged (it inserts `inreadN` slots); the renderer uses the in-article `source` and pool from settings for those slots. Different in-article slots on the same page try to show different creatives when the pool allows.
   - Interstitial: when `interstitial.source` is custom, build the overlay from the picked creative using the existing header (logo, countdown, "Continue to Site »", auto-close, Escape). Refactor `client/interstitial.ts` so it takes a content element instead of assuming a GAM iframe. Impression counts when the overlay is shown.
   - Sticky mobile footer: the CSS currently reveals the region when it contains an `iframe`; extend it to reveal when a `.customAd` has rendered content (`:has(.customAd a)`).
6. **CSS** in `src/ads/ads.css`: label style, `object-fit: contain` media inside the reserved box, unmute button, focus ring on the link, reduced-motion handling.
7. **Tests**: unit – weighted pick and schedule filter (mock clock and random), pool serialization, impression timer (fake timers + IO stub), click/video events, reduced motion, interstitial with custom content, Google positions suppressed without `gptPath`; int – a custom placement renders the pool and no `.googleAds`; ads on with no `gptPath` and only custom placements outputs no gpt.js.

## Phase 4 – E2E, visual check, docs

- Playwright (extend the `ads` project, GPT stubbed): create two creatives (an image and a short generated MP4/WebM fixture with a poster) via the REST API, set one placement and the in-article source to custom; assert rendered `<img>`/`<video>`, link attributes, weighted pick deterministic under a seeded `Math.random`, schedule (an ended creative never shows), `ad_impression` / `ad_click` / `ad_video_start` requests to `/next/events` (intercept and inspect the batch; analytics provider `demo`), custom interstitial, sticky footer on mobile. Clean up created documents and media.
- Screenshots at 1440 and 390 for one theme with custom ads in each region.
- Docs: extend `docs/ads.md` (editor guide: uploading, formats and sizes, scheduling, weights, video rules, where results appear; developer guide: data flow, events, widget) and `docs/analytics.md` (new events and widget); HANDOFF note about `clientUploads` and the S3 CORS rule.
- Final: tsc, lint, `npm run test:int` (unit + int), `npm run test:e2e`.

## Delegation

Sonnet 5.5 subagents, one phase at a time, each reviewed before the next (phase 1 changes the schema; phases 2 and 3 share `src/ads/client` ↔ `src/analytics/client` boundaries, so they run in order, not in parallel). An independent code review runs after phase 3. Nothing is pushed until you ask.

## Out of scope

Custom ads as a fallback when Google returns nothing; the skin; frequency capping per visitor; A/B reporting beyond per-creative numbers; billing-grade (third-party verified) counts. Counts exclude signed-in users, DNT/GPC visitors and bots, and follow the analytics consent mode, so they run lower than raw ad-server numbers.

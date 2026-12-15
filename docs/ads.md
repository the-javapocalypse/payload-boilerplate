# Ads (Google Ad Manager)

Ads are Google Ad Manager (GAM) slots loaded with GPT (`gpt.js`). Creatives, line items and the ad unit tree live in GAM; this site only stores configuration and renders empty slot containers that GPT fills. The original plan is in [ads-plan.md](ads-plan.md).

## Editor guide

### Turn ads on

Admin > Ads > **Ad settings**:

1. Tick **Enable ads**.
2. Fill **GPT ad unit path** with the network code and ad unit, without a leading slash (for example `21817151130/esquire_en`; the code adds the slash).

With ads disabled the site outputs no `gpt.js`, no ad scripts, no ad markup and no inline ad style (`ads.css` itself is always imported by the layout; it is inert without ad markup), and editor-placed Ad slot blocks are dropped from the public page. With ads enabled but an empty path only custom (uploaded) ads run: Google positions render nothing and `gpt.js` is not loaded. Only administrators can change ad settings; editors place Ad slot blocks.

Other settings in the same screen:

| Setting | What it does |
| --- | --- |
| Single request mode | One ad request for all slots (GPT `enableSingleRequest`). Off by default. |
| Native GPT lazy load | Slots below the fold are requested as they approach the viewport (fetch margin 200%, render margin 0, mobile scaling 2). On by default. |
| Slot refresh | Off by default. When on, refreshable slots in view for 50% or more are re-requested every N ms, at most M times per slot (default 30000 ms and 3). 300x250 and 300x600 refresh only on posts at 1024px and wider; the 320x50 banner refreshes everywhere. |
| In-article ads | See below. |
| Interstitial | Logo, header colours (the default text colour is dark, for contrast on the yellow), "you can skip" seconds, auto-close seconds and **Show once per session** (on by default) of the full-screen ad. |
| Sticky sidebar | The sidebar rail sticks while scrolling on wide screens (on by default). |
| Billboard pull-up | One path per line. On those paths, on screens narrower than 992px, the billboard sticks to the top until it has rendered for the timeout (default 5000 ms). Off unless paths are listed. |
| Consent | See "Consent" in the developer guide. |

### Placements and regions

Admin > Ads > **Ad placements** decides where a slot type appears (this replaces an Ad Inserter style plugin). Each placement has:

- **Slot type** (Ad slot types: name and sizes per device) and **Slot index** (unique; the DOM id becomes `ad-slot-<index>`). Slot type names and slot indexes (also the Ad slot block's) accept letters, digits, hyphens and underscores only; an index must not start with `inread` or `b-` (reserved for the injected in-article slots and block-derived ids).
- **Region**: *Top* (right after the header), *Sidebar*, *After content*, *Sticky footer* (fixed at the bottom, mobile only), *Interstitial* (full-screen overlay), *Skin* (wallpaper behind the page).
- **Page types**: home, post, page, posts index, category, tag, author, date archive, search.
- **Devices**: all, desktop or mobile. **Order** sorts placements inside a region.
- **Include / exclude categories**: apply on posts and category archives.
- **Wrapper style**: inline CSS for the wrapper, for example `margin:15px auto;text-align:center`.

The *Sidebar* region is drawn by the single (post) and archive templates only, so it shows on posts and on category, tag, author and date archives, not on the home page, pages, the posts index or search. For the home page add Ad slot blocks (below).

Seeded on first start (only when the collections are empty, never overwritten, and a deleted entry is not brought back; safe when several instances start on an empty database at once): the Esquire catalogue of slot types and these placements: Billboard 970x250 (index 1, top, all pages), Mobile sticky banner 320x50 (2), Interstitial 750x450 (3, every page type except page), Sidebar MPU 300x250 (6) and half page 300x600 (4) on posts and archives, and a disabled Skin (12).

### The Ad slot block

In a post or page body, add the **Ad slot** block (group Advanced). Pick a slot type and optionally a slot index (empty: the id is derived from the block). Use it for home page MPUs and anything a placement cannot express. Not available in synced patterns.

### In-article (in-read) ads

On public posts, ads are injected automatically into the body, using the slot types `inread1` to `inread5` in order. Settings (Ads > Ad settings > In-article ads):

- **Positions**: after which counted unit, comma separated (default `1, 3, 9, 12, 15`).
- **Count block types**: paragraphs, lists, quotes, images, pull quotes, galleries (default paragraph, list, quote, image). Empty paragraphs never count.
- An ad never goes after the last two counted units, and there are at most as many ads as in-read slot types (5). A text block is split around an ad when needed.
- **Sticky in-article ads**: the in-read slot sticks inside a taller container while scrolling.

Drafts and the visual editor never get injected ads.

### Interstitial, pull-up and skin

- **Interstitial**: the 750x450 slot (320x480 on mobile) renders into a full-viewport overlay after the creative loads, with a yellow header ("You can skip this ad in N", then "Continue to Site"). It closes on the button or a click on the overlay, both only after the countdown has finished; on Escape at any time; and after the countdown plus the auto-close seconds. Closing restores page scroll and stops the creative (the GPT slot is destroyed and the iframe removed, so a video does not keep playing). A route change closes it too. With **Show once per session** on (default) a visitor sees it at most once per browser session (a `sessionStorage` key; an interstitial already seen is not requested again, and blocked storage just means no cap); off, it shows on every page view. Changing the default header text colour does not touch a value already saved in Ad settings.
- **Pull-up**: see the table above.
- **Skin**: enable the seeded *Skin* placement (region Skin, slot banner2x2, choose page types). The 2x2 slot is a trigger; the wallpaper creative comes from GAM and paints behind the content.

### Custom ads (your own images and videos)

Besides Google, any position can show your own ads. Administrators manage them in Admin > Ads > **Custom ads**; editors can see them and pick them in Ad slot blocks.

1. **Upload**: create a Custom ad, choose an image or a video from the media library (upload it there or from the picker). Images: JPEG, PNG, WebP, GIF or AVIF (SVG and other image types are not accepted for custom ads, even though the media library takes them). Videos: MP4 or WebM up to 50 MB; they play muted on a loop, start when at least half visible and pause when scrolled away. Every video has a play/pause button next to the sound button; a video you pause stays paused until you press play again, and with reduced motion it starts paused. A **video needs a poster image** (shown before it plays, and for visitors who prefer reduced motion). Optionally add a different file for mobile (screens narrower than 992px).
2. **Link**: a full `http://` or `https://` link. It opens in a new tab by default (links carry `rel="sponsored noopener"`). Add alt text for screen readers; the label above the ad defaults to "Advertisement".
3. **Fits ad formats**: tick the formats the file was made for (for example `banner300x250`). A position only offers and shows creatives that fit its format; match the pixel size of the format, the file is scaled to fit inside the reserved box, never cropped.
4. **Schedule**: optional start and end. Before the start and from the end on the ad is never shown, even on pages that were cached earlier (the browser checks the exact time). Because the site data is cached, an ad that has a start time is loaded into the page data up to 10 minutes before it (its file URL and link can then be read in the page source, but nothing is displayed), and the data is rebuilt at least every 5 minutes, so a scheduled ad shows up on a page at most about 5 minutes after its start. Ads that start more than 10 minutes from now are not in the page at all.
5. **Weight** (1 to 100): when several ads are live in one position, one is picked per page view in proportion to its weight (3 shows three times as often as 1). Switch **Enabled** off to pause an ad.
6. **Use it**: on an Ad placement, an Ad slot block, the In-article ads setting or the Interstitial setting, set **Ad source** to *Custom ads* and choose the ads. Every position defaults to Google, so existing setups do not change. The skin cannot use custom ads. A position with no live custom ad shows nothing and takes no space. The sticky mobile footer appears only when it has an ad to show.
7. **Results**: Admin > Analytics > **Ads** shows impressions, clicks, click-through rate, video starts and completions per ad and per position, for the chosen date range. An impression is counted when at least half of the ad has been visible for one second. Counts exclude signed-in users, visitors with Do Not Track, bots and people who declined analytics, so they run lower than an ad server's. Needs an analytics provider ([analytics.md](analytics.md)).

Custom ads are not public data: only administrators and editors can read the collection through the admin or the REST/GraphQL API; the site reads it on the server.

### Ads on a single post or page

Posts and pages have an **Ads** tab (next to Content and SEO) to change ads for that one document. Administrators and editors can change it; authors and contributors see it read-only. Everything defaults to **Site default**, so existing posts and pages are unchanged.

- **Ads on this page**: *Site default* or *No ads*. No ads removes every ad on the page: placements, in-article ads, the interstitial and the Ad slot blocks in the body. The gaps close and no ad slots are defined for that page view (gpt.js still loads site-wide when a GAM path is set).
- **Per position** (hidden with No ads): Billboard (top), Sidebar, After content, Sticky mobile footer, Interstitial and, on posts only, In-article. Each is *Site default* (whatever the placements and ad settings say), *Off* (nothing in that position on this page) or *Custom ads* (choose one or more of your custom ads).
- **Custom ads** means only the chosen ads: they replace Google and custom ads alike in that position. Each ad of the position shows the chosen ads that fit its size, so a position with a 300x250 and a 300x600 slot needs a chosen ad of each size to fill both; a slot with no fitting chosen ad stays empty on that page. The picker lists only ads made for the position's formats, and saving checks it again. Rotation, schedule and reporting work as for custom placements (reports still group by the placement, `inread:<n>` or `interstitial`).
- A position can only change what already exists: a position with no matching placement for that page type (for example the sidebar on a static page, or in-article ads switched off in Ad settings) stays empty whatever you choose.
- Ad slot blocks in the body are controlled by the blocks themselves; only *No ads* removes them.
- In preview the overrides apply, so you can check the result. *No ads* hides the placements there, but the Ad slot blocks stay in the body so the inline editor keeps working (they are removed on the live page).

### Preview

In draft mode (preview, inline editor) GPT is never loaded. Slots show as dashed boxes with the slot type and index so editors can see where ads go.

## Developer guide

Code lives in `src/ads/`; the contract and theme notes are in [themes.md](themes.md) ("Ads").

### Data flow

1. `data.ts` `loadAds()` reads `ad-settings`, `ad-slot-types` and enabled `ad-placements` (depth 1) and returns `null` when ads are disabled (an empty path no longer disables ads: `googleEnabled` is false then). It also loads the `ad-creatives` (depth 1) that are enabled, not yet ended and either have no `startAt` or start within `SCHEDULE_LEAD_MS` (10 minutes) from now, keyed by id; a later campaign never reaches the public HTML. It is cached with `unstable_cache` under the tag `ads` with `revalidate: 300` (so the 10 minute window moves forward at least every 5 minutes, and a campaign appears at most about 5 minutes after its start without leaking earlier; page HTML caches on top of that add their own delay) and per request with React `cache`; draft mode reads fresh.
2. A route calls `resolve.tsx` `resolvePageAds({ pageType, doc, categories, path })`. It builds the targeting (`targeting.ts`), resolves placements per region (`placements.ts`: page type, device, category include/exclude, order) and returns `{ config, regions, targeting, ... }`, or `null` when ads are off.
3. `AdsAround` renders `regions.top` before the template and after-content, sticky-footer, interstitial and skin after it, plus the client `<AdPage>` (never in draft). `adsProp()` passes `regions.sidebar` to the template as `ads.sidebar`. Posts additionally call `withAdsBody(doc, ads, { inread: true, isDraft })`, which runs `inread.ts` to inject synthetic `adSlot` blocks (and drops editor `adSlot` blocks when ads are off). Routes pass `isDraft` themselves because `ads` is `null` when ads are off: in draft mode the body is never injected into or filtered, so inline-editor `layout.N` paths do not shift (custom blocks still get their pools).
4. The root layout renders `AdsScripts`: per-slot-type min-size CSS (`slotSizeCss`) and, only when `googleEnabled`, an inline bootstrap script (`googletag.cmd`, `window.adsConsent` queue, Consent Mode defaults) and `gpt.js` via `next/script` `afterInteractive`. `ads.css` is imported once by the layout, always (also when ads are off), and is not theme scoped.
5. `AdSlot.tsx` renders `<div class="code-block code-block-<index> ads-role-<role>"><div class="googleAds" id="ad-slot-<index>" data-adtype data-device data-index>`; in-read slots are wrapped in `.ps-rl`. Slot sizes come to the browser as a JSON map in the `AdPage` props, there is no client fetch.

### Custom ads (rendering)

A position with source `custom` (placement, Ad slot block, in-article setting, interstitial setting) shows uploaded images or videos instead of a Google slot. Editor guide: "Custom ads" above.

- `pool.ts` serializes a position's creatives (`CustomAdCreative`: id, name, media/mobileMedia/poster as `{url, mimeType, width, height, srcset?}`, `clickUrl`, `openInNewTab`, `alt`, `label`, `startAt`, `endAt`, `weight`). Creatives that are disabled, ended or starting later than 10 minutes from now (not loaded), no longer fit the slot type (fit is only validated on save) or have no file or an invalid link are dropped. The link check is `isHttpUrl` in `validation.ts`, shared with the save validator: `http://` or `https://` followed by a host (`https:evil.com` is rejected in both places).
- Placements: `resolve.tsx` renders `CustomAdSlot` for custom placements in every region except the skin; the interstitial is custom when the placement or, for a Google placement, `ad-settings.interstitial.source` says so. Google placements render nothing when `googleEnabled` is false, and `AdPage` is not mounted then.
- Ad slot blocks and in-article slots: `withAdsBody` attaches the serialized pool as `adCustom` to custom blocks (so the block renderer stays synchronous; draft mode only gets this, no injection), drops Google blocks without a GPT path, and for in-article source `custom` marks the injected `inread-<n>` blocks with the in-article source and pool. A custom block rendered outside `withAdsBody` (for example inside a synced pattern) renders nothing.
- `CustomAdSlot` (server) renders the Google-like wrapper (`.code-block ... .ads-source-custom`, `.ps-rl` for in-article) with the client `client/CustomAd.tsx` as `.customAd` (never `.googleAds`, so `AdManager` ignores it). The server only reserves space (`.customAd[data-state="pending"]`, same min sizes as Google).
- `CustomAd` (client, remounted per pathname) picks in the browser with `custom.ts` `pickCreative` (live now by `startAt <= now < endAt`, then weighted random; sibling in-article slots avoid each other's creatives while the pool allows). Nothing live: `data-state="empty"`, CSS collapses the wrapper. Draft mode renders the pick and sends no events.
- Events go through `trackAdEvent` (`src/analytics/client/ads.ts`): `ad_impression` after at least 50% visible for 1 s continuously (once per slot per page view; the interstitial counts when the overlay is shown), `ad_click` on click or middle click, `ad_video_start` on the first play, `ad_video_complete` the first time playback passes 95%. Placement keys: placement id, `block:<id>`, `inread:<n>`, `interstitial`.
- Video: muted, looping, inline; plays at 50% visible and pauses below; a play/pause toggle (`.customAd-playpause`, `aria-pressed`, label "Pause video"/"Play video") and the sound button sit outside the link and send no click event (WCAG 2.2.2: moving content needs a pause control). A manual pause is remembered: the visibility observer does not restart the video until the visitor presses play. `prefers-reduced-motion` means no autoplay (the poster shows and the toggle starts as "Play video"). The mobile file is used under 992px. A double click on an ad (two `ad_click` within 1 s in one slot) counts once.
- Interstitial: with **Show once per session** on, the custom interstitial uses the same helper and `sessionStorage` key as the Google one (`client/interstitialSeen.ts`, `ads:interstitial-seen`): an interstitial of either kind marks the session as seen, and once seen the custom one renders as empty (`data-state="empty"`) and loads nothing. `client/interstitial.ts` `buildInterstitial(content, options, win, onClose?)` builds the overlay around any content element (GAM slot or `.customAd`). Focus: the dialog takes focus when shown (then the Continue button), Tab is trapped inside while open and focus returns to the previous element on close (a GAM iframe's own content cannot be trapped).
- Access: `ad-creatives` read is admin/editor only (`isAdminOrEditor`). `src/ads/data.ts` reads it with `overrideAccess: true`; anonymous REST/GraphQL, and relationships populated on public responses, get ids only, never creative documents.
- Sticky footer: the region shows when it holds an `iframe` or a `.customAd a`.
- `ad-creatives` changes clear the `ads` cache tag.
- Media types: creatives accept JPEG, PNG, WebP, GIF, AVIF, MP4 and WebM only (`adImageOrVideo` / `adImageOnly` in `utilities/mediaFilters.ts`, also checked by the field validators); the Media collection itself still takes any `image/*`, MP4 and WebM.
- Known gaps: the Media library accepts videos everywhere, and the rich text (Lexical) upload node can still pick a video, which then renders as a broken image; the SEO social image is limited to images. Anything outside a creative's `media`, `mobileMedia` and `poster` is not restricted to the ad formats.

### Targeting keys

Page level key-values, set after `clearTargeting()` on every route: `parent`, `sub`, `sect`, `cat`, `artid`, `url`. Values are lower-cased, stripped of `" ' , ; < >` and cut at 41 characters.

| Page | sect | cat | artid | url |
| --- | --- | --- | --- | --- |
| Home | `home` | `home-home` | `00000` | `/` |
| Post | category slugs, each preceded by its ancestors (root first), space separated; `post` without categories | first category slug (or `post`) | post id | path |
| Category archive | that category with its ancestors | category slug | category id | path |
| Other archives, search, pages | the page type | the page type | `00000` (pages: the page id) | path |

`parent` and `sub` are always the empty string. Per slot: `loading=lazy` unless the slot type is `immediate` (billboard and 320x50).

### AdManager lifecycle

`client/AdManager.ts` is one instance per window (`getAdManager`). `AdPage` calls `mount` in an effect keyed on pathname, page type and targeting, and `unmount` on cleanup:

- `unmount`: stop refresh, clear timers, `googletag.destroySlots(...)` for the route's slots, remove the body classes.
- `mount`: set body classes (`has-sticky-ad-sidebar`, `has-sticky-inread-ads`, `has-pullup-ad-billboard`), then inside `googletag.cmd.push`: `clearTargeting`, page targeting, privacy settings, once only `enableSingleRequest` / `enableLazyLoad` / `enableServices`, then every `.googleAds` in the DOM becomes a slot (`defineSlot('/'+gptPath, sizes, id)`, size mapping `[992,0] desktop`, `[200,0] mobile`, `[0,0] desktop`, `setCollapseEmptyDiv(true,true)`, `addService`) and `display(id)` is called. Slots with no size on the current device (320x50 on desktop) are skipped. Ids are never reused while live. The single `slotRenderEnded` listener adds `gpt-slot-rendered`, builds the interstitial and starts the pull-up timeout.
- A newer `mount` supersedes a queued older one (generation counter). In dev, React strict mode mounts, unmounts and mounts again, so destroy and define calls appear twice.

### Consent

Consent Mode v2 defaults (settings, default denied, `wait_for_update` 500 ms) are set by the inline bootstrap before `gpt.js`. With `mode: none` no Consent Mode code is emitted and ads are personalised; `nonPersonalizedUntilConsent` (default on) applies in `consent-mode-v2` only and sets `nonPersonalizedAds` until `ad_storage` and `ad_personalization` are granted. There is no banner UI. A CMP calls:

```js
window.adsConsent.update({
  ad_storage: 'granted',
  ad_user_data: 'granted',
  ad_personalization: 'granted',
  analytics_storage: 'granted',
})
```

It forwards `gtag('consent','update',...)` and re-applies `nonPersonalizedAds`; only when personalisation actually flipped does it refresh, and only the slots that already show an ad (the rest request with the new state anyway). The bootstrap installs `window.adsConsent` as a queue (`{ q, update }`), so calls made before the first page mounts are replayed when `AdManager` starts.

Caveats:

- Without a CMP that calls `adsConsent.update`, the defaults (denied) apply for the whole visit and ads stay non-personalised (`nonPersonalizedUntilConsent` on). There is no banner in this code.
- The Consent Mode signals pushed to `dataLayer` may not reach GPT unless the Google tag (gtag.js or GTM) is on the page. What this code itself enforces is `setPrivacySettings({ nonPersonalizedAds })`.
- Traffic from the EEA, UK and Switzerland normally needs a TCF-certified CMP (Google requires it for AdSense/Ad Manager serving there); Consent Mode alone is not a substitute.

### Per-post overrides

The `adOverrides` group (`src/collections/postAdsFields.ts`, on `posts` and `pages`; `inread` on posts only) holds `mode` (`default` | `off`) and, per position (`top`, `sidebar`, `afterContent`, `stickyFooter`, `interstitial`, `inread`), `{ mode: 'default' | 'off' | 'custom', creatives: ad-creatives[] }`. Access: create and update are `isAdminOrEditorField` on the whole group (others keep the stored value when they save other fields); read follows the document, and creatives come back as ids for anonymous readers. The Ads tab is appended by `adsTabPlugin`, which runs after the SEO plugin (its `tabbedUI` makes the Content | SEO tabs; if the first field were not a `tabs` field the group would be appended as plain fields). `creatives` has a `filterOptions` picker and a server `validate` (reusing `creativesFitProblem` from `adCreativeFields.ts`): the allowed slot types are those of the enabled placements in the position's region; in-article and interstitial use the slot types by role.

The routes pass the document's overrides: `resolvePageAds({ doc, overrides, ... })`. Order of resolution: page type, then categories (`placementsFor`), then the document's overrides (`applyPlacementOverrides` in `placements.ts`):

1. `mode: 'off'` makes `resolvePageAds` return `null` (the same as ads being off: no regions, no `AdPage`), and `withAdsBody(doc, null)` drops the Ad slot blocks (kept in draft mode, so inline-editor paths stay stable).
2. A region set to `off` loses its placements. A region set to `custom` maps each placement to a custom one (`source: 'custom'`, `creatives` = the chosen ads that fit its slot type, via `buildPool`) and drops placements with no fitting ad. `placementKey` stays the placement id; the interstitial keeps `interstitial` and its once-per-session handling. The skin has no override.
3. `withAdsBody` reads `doc.adOverrides.inread`: `off` injects nothing, `custom` injects custom `inread-<n>` blocks carrying the chosen ads (even with a Google site setting or without a GPT path).

Overrides come with the document (per request, already part of the post); creatives are already in the cached ads data, so no extra query. Draft preview applies them and follows the existing draft rules (no GPT, no events). Tests: `tests/unit/ads-overrides.spec.tsx`, `tests/int/ads-overrides.int.spec.tsx`, and two cases in the custom ads block of `tests/e2e/ads.e2e.spec.ts`.

### Sticky offset (`--mast-depth`)

The sticky rail and sticky in-read slots start below a sticky or fixed header. `AdManager` measures `.site-header` (height plus its computed `top`, so the admin bar and floating offsets count) when its computed position is `sticky` or `fixed`, sets `--mast-depth` on `:root`, and keeps it current with a `ResizeObserver` and on window resize. A header that scrolls away clears it, so any theme CSS value (the ooo theme has `7rem`) or 0 applies. Themes need no value of their own.

### Caching

Tag `ads` (`CACHE_TAGS.ads`) is cleared by `src/cacheRevalidation.ts` after any change to `ad-settings`, `ad-slot-types`, `ad-placements`, `ad-creatives` and media (the interstitial logo). A saved setting is live on the next request. Independently of the tag the ads read expires every 5 minutes, which is what moves the "starts within 10 minutes" window of scheduled custom ads forward.

### Tests and the GPT stub

- Unit (`tests/unit/ads-*.spec.ts*`): targeting, placements, in-read, markup and scripts, `AdManager` with a fake `googletag`; `ads-custom.spec.tsx` (pick, pool, markup, body handling) and `ads-custom-client.spec.tsx` (jsdom: impression timer, clicks, video, reduced motion, interstitial).
- E2E (`tests/e2e/ads.e2e.spec.ts`, project `ads`): GPT stubbed and every non-localhost request blocked; the custom ads block creates real creatives through REST, intercepts the `/next/events` batches in the browser (the server drops headless browsers as bots) and removes everything it created.
- Int (`tests/int/ads-*.int.spec.ts*`): seed idempotency, access, `loadAds()`, routes, `ads-custom-render.int.spec.tsx` (custom positions, no GPT path).
- e2e (`tests/e2e/ads.e2e.spec.ts`, project `ads`, runs last and alone because it turns ads on site-wide): `page.route` answers `securepubads.g.doubleclick.net` with a stub that records every call on `window.__gptCalls` (`defineSlot`, `setTargeting`, `slot.setTargeting`, `display` with the size picked for the viewport, `destroySlots`, `enableServices`, ...) and aborts every other non-localhost request, so Google is never contacted. Set `window.__gptRender = true` (`page.addInitScript`) to make the stub insert a coloured iframe of the slot size and fire `slotRenderEnded`, which shows layouts, the sticky banner and the interstitial. The demo themes use plain anchors, so client-side navigation in tests uses `window.next.router.push(...)`.
- Run e2e against a throwaway database, never a real one: start a local `mongod` and run the dev server and Playwright with `DATABASE_URL=mongodb://127.0.0.1:27018/ooo-ads-e2e`.

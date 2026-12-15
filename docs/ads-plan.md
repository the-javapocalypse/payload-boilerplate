# Ads (Google Ad Manager / GPT) – implementation plan

Source spec: `/Users/ali/Desktop/Work/ITP/Site Audit/reports/esquireme-en-ads-system.md` (Esquire ME EN). Goal: the same behaviour in this Payload + Next site. Creatives stay in GAM; Payload only stores configuration and places empty slot containers that GPT fills.

No payload.market plugin covers ad slots or GPT (checked 2026-12-14), so this is custom code.

## Decisions (agreed with the user)

| Topic | Decision |
|---|---|
| Editor control | `ad-placements` collection (Ad Inserter replacement) **plus** an `adSlot` layout block. In-article ads injected automatically. |
| Themes | Core renders ad regions; every theme gets them. Sidebar ads are passed through the theme contract; all four themes render them. |
| Consent | Google Consent Mode v2 defaults before GPT, plus a small JS API for a future CMP. No banner UI. |
| Optional features | Build **slot refresh** and **billboard pull-up + skin** (both default OFF). Do **not** build custom IntersectionObserver lazy load, infinite-scroll ads or the debug/skeleton panel. Native GPT lazy load is built and ON. |
| Known quirks | Do not copy the quirks listed in spec §7 ("Known quirks"). |

## Data model (Phase A, schema)

Admin nav group: new group **Ads** (add it to `NAV_GROUP_ORDER` before `Users`). Access: read public for what the frontend needs (`ad-settings`, `ad-slot-types`, `ad-placements`), write admin only (`isAdmin`) – editors only place `adSlot` blocks.

### Global `ad-settings` (label "Ad settings")
- `enabled` checkbox (default false). Master switch; with it off, or `gptPath` empty, no gpt.js and no slot markup are output.
- `gptPath` text, e.g. `21817151130/esquire_en` (no leading slash; the code adds it). Default empty.
- `enableSingleRequest` checkbox, false.
- `lazyLoad` group: `enabled` true, `fetchMarginPercent` 200, `renderMarginPercent` 0, `mobileScaling` 2.
- `refresh` group: `enabled` false, `intervalMs` 30000, `checkMs` 1000, `max` 3.
- `inread` group: `enabled` true, `positions` text `1, 3, 9, 12, 15` (validate: comma-separated positive ints), `countBlockTypes` select hasMany (`paragraph`, `list`, `quote`, `image`, `pullQuote`, `gallery`), default `paragraph, list, quote, image`, `sticky` checkbox false.
- `interstitial` group: `logo` upload (media), `logoAlt`, `headerBackground` `#ffd300`, `headerText` `#ffffff`, `skipSeconds` 5, `autoCloseSeconds` 10.
- `stickySidebar` checkbox true.
- `billboardPullup` group: `paths` textarea (one path per line), `timeoutMs` 5000.
- `consent` group: `mode` select `none | consent-mode-v2` (default `consent-mode-v2`), `defaultAdStorage` / `defaultAdUserData` / `defaultAdPersonalization` / `defaultAnalyticsStorage` select `granted|denied` (default `denied`), `waitForUpdateMs` 500, `nonPersonalizedUntilConsent` checkbox true.

### Collection `ad-slot-types` (replaces `adSlotArr`)
`name` (text, unique, e.g. `banner970x250`), `desktopSizes` and `mobileSizes` (array of `{width, height}`; empty = no slot on that device), `immediate` checkbox (no `loading=lazy` targeting), `refreshable` checkbox, `minWidth`, `minHeight`, `mobileMinWidth`, `mobileMinHeight` (CLS reservation), `role` select `standard | interstitial | sticky-footer | skin | inread`.

Seed (idempotent, create only missing by `name`) the full catalogue from spec §5: banner970x250, banner728x90, banner320x50, banner300x250, banner300x600, banner750x450 (interstitial), banner450x450, banner2x2 (skin), inread1–inread5 (exact sizes from the spec, incl. 1×1 and 300×251–255). `immediate`: banner970x250, banner320x50. `refreshable`: banner320x50, banner300x250, banner300x600.

### Collection `ad-placements` (replaces Ad Inserter blocks)
`title`, `enabled` checkbox, `slotType` relationship → `ad-slot-types`, `slotIndex` text (DOM id becomes `ad-slot-<slotIndex>`; unique among placements), `region` select `top` (after header) | `sidebar` | `after-content` | `sticky-footer` | `interstitial` | `skin`, `pageTypes` select hasMany `home | post | page | posts-index | category | tag | author | date | search`, `devices` select `all | desktop | mobile`, `order` number, `categoriesInclude` / `categoriesExclude` relationship hasMany → `categories` (apply on posts and category archives), `wrapperStyle` text (inline CSS for the `.code-block` wrapper, e.g. `margin:15px auto;text-align:center`).

Seed the Esquire equivalents (idempotent, only when the collection is empty):
| Title | Slot | Index | Region | Page types |
|---|---|---|---|---|
| Billboard | banner970x250 | 1 | top | all page types |
| Mobile sticky banner | banner320x50 | 2 | sticky-footer | same as billboard |
| Interstitial | banner750x450 | 3 | interstitial | post, home, category, tag, author, date, search, posts-index (not page) |
| Sidebar MPU | banner300x250 | 6 | sidebar | post, category, tag, author, date (the templates that render the rail) |
| Sidebar half page | banner300x600 | 4 | sidebar | post, category, tag, author, date (the templates that render the rail) |
| Skin | banner2x2 | 12 | skin | none, `enabled: false` |

Homepage MPUs/half page (Esquire blocks 5, 7, 11) are **not** placements: editors add `adSlot` blocks to the Home page.

### Block `adSlot` (label "Ad slot", group Advanced)
Fields: `slotType` relationship → `ad-slot-types` (required), `slotIndex` text (optional; when empty the renderer uses `b-<block id>`). Added to `postBlocks` and `pageBlocks` (not to synced patterns). Follow the block-builder conventions (thumbnail/icon SVG, base renderer, preset if the pattern requires it).

Then `npm run generate:types`, importmap, tsc.

## Server side (Phase B)

All under `src/ads/` (new), plus small edits to routes, contract and themes.

1. **Loader** `src/ads/data.ts`: `loadAds()` returns `{settings, slotTypes, placements}` (placements depth 1 with slot type populated, enabled only), cached with `unstable_cache` under a new `CACHE_TAGS.ads = 'ads'`; draft mode bypasses the cache. Register `ad-settings`, `ad-slot-types`, `ad-placements` in `src/cacheRevalidation.ts`. Returns `null` when ads are disabled or `gptPath` is empty.
2. **Targeting** `src/ads/targeting.ts` (pure): `{parent:'', sub:'', sect, cat, artid, url}` with the spec §3 rules: lower-case, strip `" , ; < > '`, max 41 chars; `sect` = category slugs plus their parent slugs, parent first, space-joined; `cat` = first category slug (keyword); `artid` = doc id; homepage `sect=home`, `cat=home-home`, `artid=00000`, `url=/`. Category archive: `sect` = category + parents, `artid` = category id. Other archives/search: `sect` = page type, `artid=00000`.
3. **Placement resolver** `src/ads/placements.ts` (pure): `placementsFor({pageType, categoryIds, placements})` → grouped by region, sorted by `order`, honouring include/exclude.
4. **In-read injection** `src/ads/inread.ts` (pure): input = post `layout` (or legacy `content` wrapped as one text block), settings, inread slot types. Walk top-level layout blocks; inside `text` blocks walk the Lexical root children. Counted units: non-empty paragraph, list, quote nodes inside text blocks, plus top-level `image` / `pullQuote` / `gallery` blocks per `countBlockTypes`. Empty paragraphs (no text) never count. After the N-th counted unit, when N is in `positions` and the unit is not in the last 2 units, insert a synthetic `adSlot` block `inread<k>` (k = 1,2,… in order, capped by the number of inread slot types). A text block that needs an ad in the middle is split into several synthetic text blocks (same id + suffix) with partial `root.children`. Only applied on the public post route, never in draft mode (inline-editor paths must stay intact).
5. **Contract** (`src/themes/contract.ts`): add optional `ads?: TemplateAds` (`{ sidebar: ReactNode | null }`) to Single, Archive, Home, Search and Page template props. Document it in `docs/themes.md`.
6. **Routes**: post, page/front page, posts index, category, tag, author, date and search routes call one helper `resolvePageAds({pageType, doc, categories, path})` that returns `{targeting, regions}` and render:
   - `regions.top` before the template (inside `<main>`, right after the header),
   - `regions.afterContent` after the template,
   - `regions.stickyFooter`, `regions.interstitial`, `regions.skin` (fixed-position, output once),
   - `regions.sidebar` passed as `ads.sidebar`,
   - `<AdPage targeting={…} settings={clientSettings} />` (client, below).
   Nothing is rendered when `loadAds()` is null. In draft mode render the containers but do not load GPT (use a dashed placeholder style so editors see where ads go).
7. **Themes**: base gets `AdRail` (`<aside id="secondary" class="ad-rail">`), rendered by base `Single` and `Archive` (and any theme that overrides those templates: twentyfive, magazine, ooo). Layout: rail sits beside the article column on wide screens (≥1200px) without changing the article width; below that it flows after the article. Each theme may restyle `.ad-rail`. Respect HANDOFF gotchas: do not paint `.site-header`.

## Client side (Phase C)

`src/ads/client/` ("use client").

1. **Markup** (`AdSlot` server component, used by placements, the `adSlot` block and in-read): `<div class="code-block code-block-<index>" style="<wrapperStyle>"><div class="googleAds" id="ad-slot-<index>" data-index="<index>" data-adtype="<name>" data-device="…"></div></div>`; `inread*` additionally wrapped in `<div class="ps-rl">`. Keep the Esquire class names and data attributes. Slot sizes for the client come from a JSON map in `AdPage` props (no client fetch).
2. **GPT loader**: `next/script` `src="https://securepubads.g.doubleclick.net/tag/js/gpt.js"` `strategy="afterInteractive"`, async, once in the root layout only when ads are enabled. Before it, an inline script that sets `window.googletag = window.googletag || {cmd: []}` and, in `consent-mode-v2`, `window.dataLayer`/`gtag('consent','default',{…, wait_for_update})` from settings.
3. **AdPage / AdManager**: on mount and on every route change (key on pathname): `googletag.destroySlots()` for the previous route's slots, `pubads().clearTargeting()` then set page targeting, `setPrivacySettings({nonPersonalizedAds})` per consent, `enableSingleRequest()` if set, `enableLazyLoad({...})` if set, then define every `.googleAds` in the DOM not yet defined: `defineSlot('/'+gptPath, allSizes, id)`, size mapping `[992,0]→desktop`, `[200,0]→mobile`, `[0,0]→desktop`, `setCollapseEmptyDiv(true,true)`, `setTargeting('loading','lazy')` unless `immediate`, `addService(pubads())`. `enableServices()` once per page life; `display(id)` per slot. Never reuse an id. Wrap all of it in `googletag.cmd.push`. Slots with no size for the current device (e.g. 320×50 on desktop) are skipped.
4. **slotRenderEnded** (one listener, registered once): non-empty → add `gpt-slot-rendered`; `banner970x250` + body `has-pullup-ad-billboard` → remove class after `timeoutMs`; `banner750x450` → interstitial: on iframe load prepend header (logo, "You can skip this ad in N", then "Continue to Site »"), add `.active`, auto-close after `autoCloseSeconds`, close on click/Escape, restore body scroll.
5. **Refresh** (only if `refresh.enabled`): refreshable slot types only, desktop ≥1024px for 300×250/300×600 on post pages, 320×50 everywhere; IntersectionObserver ≥50% visible; refresh when visible and ≥`intervalMs` since last refresh and `< max`; batched `pubads().refresh([...])`.
6. **Body classes** set by the client from settings: `has-sticky-ad-sidebar`, `has-sticky-inread-ads`, `has-pullup-ad-billboard` (current path in `billboardPullup.paths`), removed on unmount/route change.
7. **Consent API**: `window.adsConsent.update({ad_storage, ad_user_data, ad_personalization, analytics_storage})` → `gtag('consent','update',…)`, flips `nonPersonalizedAds` and refreshes defined slots. Documented for a future CMP.
8. **CSS** `src/ads/ads.css` (imported once by the root layout; not theme-scoped): port spec §8 – gaps, sticky mobile footer (fixed bottom, opacity 0 until it holds an iframe, hidden ≥1007px), CLS min sizes on `.gpt-slot-rendered` from slot type min sizes (emit per-type rules or CSS variables from the server), billboard 320×150 under 991px, sticky sidebar (`body.has-sticky-ad-sidebar .ad-rail` sticky, offset by a `--mast-depth` variable), interstitial overlay (`position:fixed; 100dvh; z-index:99999` when `.active`, CSS vars `--interstitial-header-bg/text`), skin wallpaper container, `data-device` show/hide, draft placeholders (dashed box with the slot name).
9. **Skin**: placement region `skin` renders the `banner2x2` slot in a fixed full-viewport background container behind the content; no hard-coded images (creative comes from GAM).

## Tests and verification (Phase D)

- Unit (vitest): targeting cleaning + per page type; placement resolver include/exclude/devices; in-read injection (positions, last-2 rule, empty paragraphs, text block splitting, cap at 5, legacy `content`); size mapping builder; AdManager with a `googletag` stub (defines, targeting, `loading=lazy`, destroy on route change, no duplicate ids, interstitial build, refresh caps).
- Int: seed idempotency for slot types and placements (run twice → no duplicates); `loadAds()` null when disabled/empty path; access (editor cannot write ad settings).
- e2e (Playwright): stub `gpt.js` via `page.route` (never contact Google) and assert the slot list per page type like spec §6c: home, long post (in-read 1–5), category; mobile vs desktop sticky banner.
- `npx tsc --noEmit`, `npm run lint`, `npm run test:int`, `themes:sync` clean.
- Docs: `docs/ads.md` (editor + developer guide: settings, placements, block, targeting keys, consent API, testing with the stub) and a HANDOFF entry.

## Out of scope
Custom IO lazy load, infinite-scroll ads, debug panel, skeleton mode, TCF/CMP banner, GAM setup itself, Arabic site.

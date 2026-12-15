# Ads (Google Ad Manager)

Ads are Google Ad Manager (GAM) slots loaded with GPT (`gpt.js`). Creatives, line items and the ad unit tree live in GAM; this site only stores configuration and renders empty slot containers that GPT fills. The original plan is in [ads-plan.md](ads-plan.md).

## Editor guide

### Turn ads on

Admin > Ads > **Ad settings**:

1. Tick **Enable ads**.
2. Fill **GPT ad unit path** with the network code and ad unit, without a leading slash (for example `21817151130/esquire_en`; the code adds the slash).

With ads disabled, or with an empty path, the site outputs no `gpt.js`, no ad scripts, no ad markup and no inline ad style (`ads.css` itself is always imported by the layout; it is inert without ad markup). Editor-placed Ad slot blocks are dropped from the public page too. Only administrators can change ad settings; editors place Ad slot blocks.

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

### Preview

In draft mode (preview, inline editor) GPT is never loaded. Slots show as dashed boxes with the slot type and index so editors can see where ads go.

## Developer guide

Code lives in `src/ads/`; the contract and theme notes are in [themes.md](themes.md) ("Ads").

### Data flow

1. `data.ts` `loadAds()` reads `ad-settings`, `ad-slot-types` and enabled `ad-placements` (depth 1) and returns `null` when ads are disabled or the path is empty. It is cached with `unstable_cache` under the tag `ads` and per request with React `cache`; draft mode reads fresh.
2. A route calls `resolve.tsx` `resolvePageAds({ pageType, doc, categories, path })`. It builds the targeting (`targeting.ts`), resolves placements per region (`placements.ts`: page type, device, category include/exclude, order) and returns `{ config, regions, targeting, ... }`, or `null` when ads are off.
3. `AdsAround` renders `regions.top` before the template and after-content, sticky-footer, interstitial and skin after it, plus the client `<AdPage>` (never in draft). `adsProp()` passes `regions.sidebar` to the template as `ads.sidebar`. Posts additionally call `withAdsBody(doc, ads, { inread: true, isDraft })`, which runs `inread.ts` to inject synthetic `adSlot` blocks (and drops editor `adSlot` blocks when ads are off). Routes pass `isDraft` themselves because `ads` is `null` when ads are off: in draft mode the body is always returned untouched, so inline-editor `layout.N` paths do not shift.
4. The root layout renders `AdsScripts`: per-slot-type min-size CSS (`slotSizeCss`), an inline bootstrap script (`googletag.cmd`, `window.adsConsent` queue, Consent Mode defaults) and `gpt.js` via `next/script` `afterInteractive`. `ads.css` is imported once by the layout, always (also when ads are off), and is not theme scoped.
5. `AdSlot.tsx` renders `<div class="code-block code-block-<index> ads-role-<role>"><div class="googleAds" id="ad-slot-<index>" data-adtype data-device data-index>`; in-read slots are wrapped in `.ps-rl`. Slot sizes come to the browser as a JSON map in the `AdPage` props, there is no client fetch.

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

### Sticky offset (`--mast-depth`)

The sticky rail and sticky in-read slots start below a sticky or fixed header. `AdManager` measures `.site-header` (height plus its computed `top`, so the admin bar and floating offsets count) when its computed position is `sticky` or `fixed`, sets `--mast-depth` on `:root`, and keeps it current with a `ResizeObserver` and on window resize. A header that scrolls away clears it, so any theme CSS value (the ooo theme has `7rem`) or 0 applies. Themes need no value of their own.

### Caching

Tag `ads` (`CACHE_TAGS.ads`) is cleared by `src/cacheRevalidation.ts` after any change to `ad-settings`, `ad-slot-types`, `ad-placements` and media (the interstitial logo). A saved setting is live on the next request.

### Tests and the GPT stub

- Unit (`tests/unit/ads-*.spec.ts*`): targeting, placements, in-read, markup and scripts, `AdManager` with a fake `googletag`.
- Int (`tests/int/ads-*.int.spec.ts*`): seed idempotency, access, `loadAds()`, routes.
- e2e (`tests/e2e/ads.e2e.spec.ts`, project `ads`, runs last and alone because it turns ads on site-wide): `page.route` answers `securepubads.g.doubleclick.net` with a stub that records every call on `window.__gptCalls` (`defineSlot`, `setTargeting`, `slot.setTargeting`, `display` with the size picked for the viewport, `destroySlots`, `enableServices`, ...) and aborts every other non-localhost request, so Google is never contacted. Set `window.__gptRender = true` (`page.addInitScript`) to make the stub insert a coloured iframe of the slot size and fire `slotRenderEnded`, which shows layouts, the sticky banner and the interstitial. The demo themes use plain anchors, so client-side navigation in tests uses `window.next.router.push(...)`.
- Run e2e against a throwaway database, never a real one: start a local `mongod` and run the dev server and Playwright with `DATABASE_URL=mongodb://127.0.0.1:27018/ooo-ads-e2e`.

# Per-post ad settings – implementation plan

Lets editors control ads on a single post or page: switch all ads off, or, per ad position, keep the site default, switch that position off, or show chosen custom ads. Builds on the merged Google Ad Manager (PR #3) and custom ads (PR #4) work; see `docs/ads.md`.

## Decisions (agreed)

| Topic | Decision |
|---|---|
| Where | An **Ads** tab on **Posts and Pages**. Pages have no in-article position. |
| Who | Administrators and editors change it; authors and contributors see it read-only (field-level access). |
| Custom with size gaps | "Custom" on a position means **only the chosen ads**: each placement in that position shows the chosen ads that fit its size; a placement with no fitting chosen ad shows **nothing** on that post. |
| Defaults | Everything defaults to "Site default", so existing posts and pages are unchanged. |

## Editor experience

Ads tab (next to Content and SEO):

- **Ads on this post**: `Site default` | `No ads`. "No ads" removes every ad on the post: placements, in-article ads, the interstitial and Ad slot blocks in the body. Gaps collapse and no ad script work happens for that page view (gpt.js still loads site-wide when a GAM path is set; no slots are defined).
- **Per position** (hidden when "No ads"), one row each: Billboard (top), Sidebar, After content, Sticky mobile footer, Interstitial, In-article (posts only). Each row:
  - `Site default` – whatever the placements and ad settings say.
  - `Off` – nothing in that position on this post.
  - `Custom ads` – pick one or more custom ads; the picker only offers ads that fit at least one size used in that position (e.g. 300x250 or 300x600 for the sidebar; any in-article size; the interstitial size). Rotation, schedule and reporting work as for custom placements.
- Help text explains: custom replaces Google and custom alike in that position; sizes without a fitting chosen ad stay empty; Ad slot blocks in the body are controlled by the blocks themselves (only "No ads" removes them).

## Data model (payload-schema rules; MongoDB, no migration)

Shared field factory `postAdsFields()` in `src/collections/postAdsFields.ts`, added to `posts` and `pages` as a group `adOverrides` inside a new **Ads** tab. The SEO plugin's `tabbedUI` wraps a collection's fields in a Content tab; check how it handles an existing `tabs` field in 3.94 and add the Ads tab so the admin shows Content | SEO | Ads (fallback if that is not possible: a collapsible "Ads" group in the sidebar; report which).

```
adOverrides: {
  mode: 'default' | 'off'                      // radio, default 'default'
  top | sidebar | afterContent | stickyFooter | interstitial | inread: {
    mode: 'default' | 'off' | 'custom'         // select, default 'default'
    creatives: relationship hasMany -> ad-creatives   // shown + required when mode = custom
  }
}
```

- `inread` only on posts.
- Field-level `access.update: isAdminOrEditorField` (and create) on the whole group; read stays as the post's (anonymous REST returns the group, creatives as ids only, since `ad-creatives` read is admin/editor).
- `creatives` `filterOptions`: ad creatives whose `slotTypes` intersect the slot types used by that position's placements (the region's enabled placements' slot types; in-article: inread slot types; interstitial: role interstitial). Server-side `validate` does the same fit check (filterOptions alone is UI only), reusing `src/collections/adCreativeFields.ts` helpers.
- No change to draft/versions behaviour: the group is part of the post document and versioned with it (drafts preview their own overrides).
- `npm run generate:types` with `S3_BUCKET=` so `_objectKey` does not leak into the committed types.

## Rendering

All in `src/ads/` plus the route callers.

1. **Resolver** (`resolvePageAds`): accept `overrides` (the post's or page's `adOverrides`). After `placementsFor`:
   - `mode: 'off'` → return `null`-equivalent page ads (no regions, no `AdPage`), and `withAdsBody` drops `adSlot` blocks and skips injection.
   - Per region `off` → drop that region's placements.
   - Per region `custom` → for each placement in the region, build a pool from the override creatives that fit the placement's slot type (`buildPool`, which already checks fit and liveness); a placement with an empty fitting set renders nothing; the rest render as custom (`CustomAdSlot`), whatever the placement's own source. `placementKey` stays the placement id so reporting still groups by position (add `override: true` nowhere; keep events unchanged).
   - Interstitial custom override uses the existing custom interstitial path, including once-per-session.
2. **In-article** (`withAdsBody`): `inread.mode` off → no injection; custom → injected slots get `source: 'custom'` and the override creatives (same path as the site-wide custom in-article setting).
3. **Callers**: the post route, the front page and `CatchAll` (pages) pass the document's `adOverrides`; archive, search and posts-index routes are unaffected.
4. **Draft mode**: overrides apply in preview too (so editors see the result), with the existing draft rules (no GPT, no events, placeholders for Google slots, body paths intact: "No ads" in draft hides placements but must not remove Ad slot blocks from the body, to keep inline-editor paths stable).
5. **Caching**: overrides come with the post (already per request); creatives are already in the cached ads data keyed by id, so no extra query.

## Tests

- Unit: override application on grouped placements (off, custom with full/partial/no fit, default), in-article override, mode off.
- Int: schema (defaults, editor can update, author cannot, fit validation, `inread` absent on pages); rendering: a post with "No ads" renders no ad markup or `AdPage`; sidebar custom with only a 300x250 creative renders the MPU custom and no half page; interstitial override custom; page with overrides; draft with "No ads" keeps body Ad slot blocks.
- E2E (ads project, GPT stubbed, demo analytics): one post with "No ads" (no slots defined, no gpt display calls), one with a custom billboard override (image rendered, `ad_impression` with the placement key).
- Full `tsc`, lint, `test:int`, `test:e2e` on a throwaway database.

## Docs

`docs/ads.md`: editor section "Ads on a single post or page" and developer notes (resolver order: page type → categories → post overrides). HANDOFF entry.

## Delegation

One Sonnet subagent for schema + rendering + tests (they share the field shape), then an independent review, then e2e on a throwaway database. New branch `feature/post-ads` from `main`, in a worktree; PR to `main`.

## Out of scope

Targeting by tag or by a hand-picked list of posts on placements (option 2), per-post GAM key-values, bulk editing overrides across many posts.

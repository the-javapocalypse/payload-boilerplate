# RSS/Atom feed importer — implementation plan

Branch `feature/rss-feeds` from `refs/remotes/origin/main`, in worktree `/Users/ali/Desktop/Work/ITP/ooo-rss-feeds`
(main checkout is on feature/demo-ads with uncommitted changes). Plan copied to `docs/feeds-plan.md` on the branch.

## Findings that shape the plan
- Payload jobs exist: `jobs.autoRun` every minute (scheduled publish), `shouldAutoRun` off under vitest. No `vercel.json`,
  so on Vercel nothing runs the queue today (scheduled publish included). Payload 3.94 supports task `schedule` + `/api/payload-jobs/run`
  (calls `handleSchedules`), guarded by `jobs.access.run`.
- Posts: `content` richText (lexical default editor), `excerpt`, `hero` upload→media, `author`→users, `categories`, `tags`, `publishedAt`,
  `slug` with hooks, drafts + `schedulePublish`. Media: `alt` required, s3Storage when `S3_BUCKET` set.
- `convertHTMLToLexical({ editorConfig, html, JSDOM })` ships in `@payloadcms/richtext-lexical`; jsdom is only a devDependency now.
- `src/utilities/serialLookup.ts` is NOT on main (only on feature/demo-ads). The importer creates posts one at a time and does no parallel
  lookups inside one transaction, so it does not need it.

## Libraries (npm)
- `feedsmith` 3.1 (updated 2026-11; RSS 2.0, Atom, RDF, JSON Feed; Media RSS / content:encoded namespaces; fast-xml-parser; TS types).
  Fallback if a gap shows up: `@rowanmanning/feed-parser` 2.1.
- `sanitize-html` 2.18 (Node >=22.12, matches engines).
- `jsdom` moves devDependencies → dependencies (same 28.0.0) for the HTML→Lexical converter. No new SSRF lib: `node:net` BlockList + `dns.lookup`.

## 1. `feeds` collection (`src/collections/Feeds.ts`, nav group "Posts", label "Feeds")
Access: admin/editor create/read/update/delete. Fields:
- `title`, `url` (required, http/https validated), `enabled` (checkbox, default true)
- `targetCollection` select (`posts` only for now; keeps the door open for pages)
- Defaults: `defaultAuthor`→users, `defaultCategories`→categories (hasMany), `defaultTags`→tags (hasMany)
- `importStatus` select draft|published (default draft); `useItemDate` (publishedAt from item date, else now)
- `fetchInterval` select 15m/30m/1h/3h/6h/12h/24h (default 1h); `maxItemsPerRun` number 1–50 (default 10)
- `contentMode` select full (content:encoded / atom content, fallback summary) | excerpt (summary only + "Read original" link)
- `excerptLength` number (default 300 chars, plain text)
- `featuredImage` select: auto (enclosure → media:content/thumbnail → first <img> → og:image of item page) | enclosure/media only | none
- `dedupeKey` select guid (fallback link) | link
- `appendSourceLink` checkbox (adds "Originally published at <source>" paragraph), `setCanonical` checkbox (canonical → source URL)
- Read-only sidebar group `lastRun`: `at`, `status` (ok|partial|error|running), `created`, `skipped`, `failed`, `message`, `nextRunAt`,
  plus `lockedUntil` (hidden) to stop overlapping runs.

Posts get a read-only sidebar group `feedSource` (hidden unless set): `feed`→feeds, `guid` (indexed), `sourceUrl`. Dedupe query =
`feedSource.feed == id AND feedSource.guid == key`. Imported posts' frontend canonical uses `sourceUrl` when the feed has `setCanonical`
(stored on the post as `feedSource.canonical` boolean so the page needs no feed lookup).

## 2. Import pipeline (`src/feeds/`)
- `safeFetch.ts`: http/https only; resolve DNS and reject private/loopback/link-local/CGNAT/multicast/metadata ranges (v4 + v6, mapped v4);
  connects via `node:http(s)` with a custom `lookup` that re-checks the resolved IP (no DNS-rebinding gap); manual redirects (max 3, each
  re-checked); timeout 15 s; body cap (feed 5 MB, image 10 MB, HTML page 2 MB) enforced while streaming; content-type checks; UA
  `ooo-feed-importer/1.0`. Ports 80/443 only by default.
- `parse.ts`: feedsmith → normalised `FeedItem { guid, link, title, publishedAt, summaryHtml, contentHtml, author, imageCandidates[] }`.
- `html.ts`: sanitize-html allowlist (p, headings, lists, a[href], blockquote, pre/code, strong/em, br, img for candidate extraction only);
  strips scripts/iframes/styles/on*; absolutises relative links against item link; `rel="noopener nofollow"` on links. Then
  `convertHTMLToLexical` with the posts editor config (`editorConfigFactory.default({ config })`). Inline images are dropped in v1
  (featured image only) — listed as follow-up.
- `images.ts`: download first acceptable candidate through safeFetch, sniff with sharp (real image, <= 40 MP), `payload.create` into `media`
  (alt = item title, caption = "Image: <source host>"), goes to S3 via the existing plugin. Failure → post imported without image, counted in log.
- `importFeed.ts` (`importFeed(payload, feedId, { fetcher? , now? })`): acquire lock (`lockedUntil`), fetch + parse, take newest
  `maxItemsPerRun`, for each: dedupe key → skip if post exists → build post data (title, slug via existing hook, excerpt, content,
  hero, author/categories/tags, `_status`, publishedAt, feedSource) → `payload.create` with `overrideAccess: true`, one by one, per-item
  try/catch. Writes `lastRun` summary and releases lock. Idempotent: rerun creates nothing new; a unique-ish guard is the dedupe query
  plus a compound index on `feedSource.feed + feedSource.guid`.
- `fetcher` is injectable so int tests serve fixtures without opening the SSRF guard.

## 3. Triggers
- **Run import now**: `beforeDocumentControls` client button on the feed edit view (`src/admin/feeds/RunFeedButton.tsx`, admin-ux pattern)
  → `POST /api/feeds/:id/run` collection endpoint (admin/editor only, CSRF via Payload's cookie rules) → runs `importFeed` inline
  and returns the summary; button shows it and refreshes the doc.
- **Scheduled**: Payload task `queueDueFeeds` with `schedule: [{ cron: '*/15 * * * *', queue: 'feeds' }]` queues `importFeed` tasks
  (input `{ feedId }`, retries 2) for enabled feeds whose `lastRun.at + fetchInterval <= now`. Local/long-running: add
  `{ cron: '* * * * *', queue: 'feeds' }` to `autoRun`.
- **Vercel**: add `vercel.json` schedule (Vercel Schedules, `schedules` key; cron fallback if the beta rejects it) hitting
  `/api/payload-jobs/run?allQueues=true` every 15 min, and `jobs.access.run` = admin user OR `Authorization: Bearer $CRON_SECRET`
  (constant-time compare). Side effect: scheduled publish starts working on Vercel too. Needs `CRON_SECRET` set in Vercel (you do that).
  Check plan limits on cadence before merging.

## 4. Safety
SSRF guard on feed, image and og:image page URLs; size/time limits above; max 50 items/run; per-feed lock (15 min TTL) so manual +
scheduled runs never overlap; sanitised HTML only; imported posts default to draft; errors stored truncated (no stack/secret leakage).

## 5. Tests
- Fixtures `tests/fixtures/feeds/`: `rss2.xml` (content:encoded, enclosure, guid isPermaLink=false), `atom.xml`, `media-rss.xml`,
  `no-guid.xml`, `malicious.xml` (script/iframe/onerror/javascript: links), `broken.xml`.
- Unit (`tests/unit/feeds-*.spec.ts`): parse (RSS/Atom/media), mapping (excerpt vs full, dedupe key, image candidate order, dates),
  sanitise, HTML→Lexical shape, SSRF (private IPv4/IPv6/mapped/redirect-to-private/oversize/timeout via local server), due-feed calc,
  cron-secret access.
- Int (`tests/int/feeds-import.int.spec.ts`): create feed → `importFeed` with fixture fetcher → posts created with author/cats/tags/status,
  hero media, feedSource; rerun creates 0 (idempotent); `maxItemsPerRun`; broken feed records error; `queueDueFeeds` + `payload.jobs.run`
  path; endpoint auth (anon 403, editor 200).
- Run against throwaway mongod: `INT_DATABASE_URL=mongodb://127.0.0.1:27019/ooo S3_BUCKET=`.

## 6. Docs
`docs/feeds.md` (setup, field meanings, scheduling on Vercel / self-hosted, CRON_SECRET, limits, troubleshooting), `docs/feeds-plan.md`,
short additions to `docs/operations.md` (jobs on Vercel) and `docs/security.md` (SSRF guard).

## Execution
Sonnet subagents: `payload-schema` (collection, posts fields, jobs config, types/importmap), then general-purpose for `src/feeds/`
pipeline + tests, `admin-ux` for the button. I review, run `npx tsc --noEmit`, `npm run lint`, unit + int specs, then ask before push/PR.

## Out of scope (follow-ups)
Inline image import, updating already-imported posts when the source changes, pages/custom collections as targets, per-feed keyword
filters, OPML import.

## Deviations made during implementation
- The imported body is stored as a `text` block inside `layout` (the Body field editors actually see and the themes render first), not in the hidden `content` field.
- `vercel.json` uses the classic `crons` key (the `schedules` format could not be checked: no Vercel skill in the implementing session).
- Extra files: `src/feeds/config.ts` (dependency-free constants, `isFeedDue`, so the collection config stays light) and `src/feeds/map.ts` (dedupe key, ordering, body/excerpt). Feed/endpoint code is loaded lazily from jobs/endpoints so jsdom never loads with the config.
- The per-feed lock is one atomic `findOneAndUpdate` on the Mongoose model (a Payload `update` with `where` is not atomic).
- `feedSource` and `lastRun` have field access `create/update: false` (importer uses `overrideAccess`), so they cannot be forged through the API.
- `next.config.ts`: `serverExternalPackages: ['jsdom']`.
- `jobs.access.run` allows administrators only (default was any admin-collection user) plus the Bearer `CRON_SECRET`.

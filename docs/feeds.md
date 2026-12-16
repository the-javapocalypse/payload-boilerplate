# RSS / Atom feed importer

Pulls posts from other sites' RSS 2.0, Atom, RDF or JSON feeds into **Posts**. Imported posts are drafts by default, so nothing goes live until someone reviews it.

## Quick start

1. Admin > Posts > **Feeds** > Create new.
2. Enter a title and the feed URL (`https://example.com/feed.xml`), pick an author, save.
3. Click **Run import now** (button on the feed's edit screen) or wait for the schedule. New drafts appear under All Posts; the feed's **Last run** box shows what happened.

Only administrators and editors can see or change feeds.

## Fields

| Field | Meaning |
| --- | --- |
| Title | Your label for the feed. |
| Feed URL | Public `http://` or `https://` address of the feed. Private/internal addresses are refused (see Security). |
| Enabled | Off = the schedule skips it. A manual run still works. |
| Import into | Posts (the only target for now). |
| Default author / categories / tags | Applied to every imported post. Without an author the post has none. |
| Import as | Draft (default) or Published. |
| Use the original publish date | On: `publishedAt` is the item's date (never in the future). Off or no date: the time of the import. |
| Check for new items | 15 min, 30 min, 1 h (default), 3 h, 6 h, 12 h, 24 h. The queue only looks every 15 minutes, so 15 minutes is the shortest real interval. |
| Max items per run | 1 to 50 (default 10). Each run looks at the newest N items of the feed and imports the ones it has not seen. Older items outside the newest N are never back-filled. |
| Content | Full content (uses `content:encoded` / Atom content, falls back to the summary) or Excerpt only (summary plus a "Read the original" link). |
| Excerpt length | Characters for the post's standfirst (plain text, cut at a word). Default 300. |
| Featured image | Auto: enclosure, then `media:content`, then `media:thumbnail`, then the first `<img>` of the item, then the page's `og:image`. Only enclosure / media tags. None. The first usable image becomes the post's hero and is stored in Media (alt = item title, caption = "Image: host"). |
| Identify items by | GUID (falls back to the link) or Link. Use Link when a feed changes its GUIDs. |
| Add an "Originally published at" line | Appends a source paragraph to the body. |
| Point the canonical URL at the original | The post page's `<link rel="canonical">` points at the source article. |

Sidebar **Last run** (read only): time, status (OK, Partial, Error, Running), created / skipped / failed counts, message, next run.

## What an imported post looks like

- Title, slug (generated like any other post), excerpt, hero image, author, categories, tags, status and date as configured.
- The body is one **Text** block in the post's Body, converted from sanitised HTML: paragraphs, headings, lists, links, quotes, code. Scripts, iframes, styles, event handlers and `javascript:` links are removed. Links get `rel="noopener nofollow"`; relative links are made absolute. Inline images are not imported (only the featured image).
- A read-only **Imported from a feed** box in the sidebar shows the feed, GUID and original URL.
- Items are remembered by `feedSource.feed` + `feedSource.guid`, so reruns never duplicate. A post you moved to the trash is not re-imported; a post you deleted permanently can come back while it is still among the feed's newest items.
- Imported content stays as is: later changes in the source feed are not applied (planned).

## Scheduling

Two jobs exist (Payload jobs): `queueDueFeeds` (scheduled `*/15 * * * *`, queue `feeds`) queues an `importFeed` job for every enabled feed whose last run is older than its interval; `importFeed` (2 retries) imports one feed. A per-feed lock (15 minutes) stops a manual run and a scheduled run from overlapping.

**Self-hosted / long-running server (`npm run start`, Docker):** nothing to configure. `jobs.autoRun` in `src/payload.config.ts` runs the `default` and `feeds` queues every minute.

**Vercel:** serverless has no background process, so `vercel.json` has a cron that calls `GET /api/payload-jobs/run?allQueues=true` once a day at 06:00 UTC (it queues what is due, then runs it), because the project is on the Hobby plan. Required setup:

1. Add `CRON_SECRET` (a long random string) to the Vercel environment variables, then redeploy. Vercel sends it as `Authorization: Bearer <secret>`.
2. Hobby allows cron only once a day, so on Vercel feeds update daily (plus "Run import now"). For more often, move to Pro and set `"*/15 * * * *"` in `vercel.json`, or call the URL from an external scheduler with the Bearer header (see operations.md).
3. The same cron also runs scheduled publish/unpublish jobs.

The endpoint also accepts a logged-in administrator, which is handy for testing: open `/api/payload-jobs/run?allQueues=true` while signed in as admin.

`CRON_SECRET` unset: the cron gets 401 and nothing is imported on a schedule (manual runs still work).

## Limits

15 s timeout per request; feed up to 5 MB, image up to 10 MB (and 40 megapixels), item page (for `og:image`) up to 2 MB; at most 3 redirects; ports 80/443 only; 50 items per run. Run time on serverless is capped by the function limit, so keep Max items per run modest (10) on Vercel, especially with featured images (each item may download one).

## Troubleshooting

- **Last run: Error, "Could not fetch the feed: Address is not allowed"**: the URL points at a private/internal address (localhost, 10.x, 192.168.x, ...). Feeds must be on the public internet.
- **"This is not a valid RSS, Atom or JSON feed"**: the URL returns HTML (a login page, a redirect to a consent wall) or broken XML. Open it in a browser and use the real feed URL.
- **"Response is too large" / "Request timed out"**: the feed exceeds 5 MB or the server is slow. Pick a smaller category feed.
- **Status Partial**: some items failed (message lists the first ones), the rest imported. Items with no GUID and no link cannot be tracked and are reported.
- **Nothing imports on a schedule**: check Enabled; check the host runs jobs (self-hosted: the server must be running; Vercel: `CRON_SECRET` set and cron visible in the project's Cron Jobs tab); look at the payload-jobs collection for failed jobs.
- **Status stuck on Running**: a run died mid-way. The lock expires after 15 minutes; then the next run takes over.
- **Duplicates after a feed changed its GUIDs**: switch "Identify items by" to Link and delete the duplicates.
- **No image**: the candidates failed (blocked, not an image, too large). The post is still imported; the Last run message notes it.

## Developer notes

Code in `src/feeds/`: `safeFetch.ts` (SSRF-safe fetch), `parse.ts` (feedsmith to a normalised item), `html.ts` (sanitise, HTML to Lexical), `images.ts`, `map.ts` (dedupe key, ordering, body/excerpt), `importFeed.ts` (the run), `jobs.ts` (tasks and `jobs.access.run`), `endpoints.ts` (`POST /api/feeds/:id/run`, returns `{ created, skipped, failed, status, message }`; 403 for non admin/editor, 409 while locked). `importFeed(payload, feedId, { fetcher })` takes an injectable fetcher; tests use fixtures from `tests/fixtures/feeds/`.

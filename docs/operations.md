# Operations

Local and self-managed operations for the MongoDB database and uploaded media. Deployment is out of scope for now.

## Backups

The database is MongoDB (`DATABASE_URL` in `.env`, never committed); uploads live in `media/` (gitignored). On Atlas, you can also use its built-in snapshots and point-in-time restore.

```bash
scripts/backup-db.sh                    # mongodump of DATABASE_URL (env or .env) into ./backups
scripts/backup-db.sh /path/to/dir       # explicit directory
KEEP_DAYS=30 scripts/backup-db.sh       # retention (default 14 days)
```

The script needs `mongodump` (MongoDB Database Tools). It writes a gzipped archive, `ooo-YYYYMMDD-HHMMSS.archive.gz`, and deletes archives older than `KEEP_DAYS`. Schedule it with cron, for example `0 3 * * * cd /path/to/app && scripts/backup-db.sh`. Copy the result off the machine. `backups/` is gitignored.

Back up before running any one-off data script (see [database.md](database.md)).

### Media

`media/` holds the originals and generated sizes. Back it up with `rsync -a media/ <dest>/media/` or a tarball, taken at about the same time as the DB backup. A DB row without its file gives a broken image; a file without a row is just unused.

## Restore

1. Stop the app.
2. `mongorestore --uri "$DATABASE_URL" --gzip --archive=backups/ooo-<stamp>.archive.gz --drop` (`--drop` replaces existing collections).
3. Restore `media/` if needed, then start the app.

Rehearse on a scratch database first by pointing `--uri` at a different database name.

## Logs

There is no log file. Payload and Next write to stdout/stderr of `npm run dev` / `npm run start` (pino; adjust through Payload's `logger` config if needed). Under a process manager, read its logs (systemd: `journalctl -u <unit>`). Without `SMTP_HOST`, outgoing mail (password reset, form notifications) is printed to this log; see [Email](#email).

## Email

Mail goes through `@payloadcms/email-nodemailer`, configured from env in `src/email/adapter.ts` (pure parsing, unit tested). Missing SMTP settings never stop startup, `next build`, the seed or tests.

| Variable | Meaning | Default |
| --- | --- | --- |
| `SMTP_HOST` | SMTP server. Empty = log-only mode (one startup line says so; mail is printed, not delivered). | empty |
| `SMTP_PORT` | Port. | `587` |
| `SMTP_SECURE` | `true` = implicit TLS, `false` = STARTTLS if offered. | `true` on 465, else `false` |
| `SMTP_USER`, `SMTP_PASS` | Credentials; auth is skipped when the user is empty. Never logged. | none |
| `EMAIL_FROM_ADDRESS` | Sender address. | `noreply@<host of NEXT_PUBLIC_SERVER_URL>` (`noreply@example.com` on localhost) |
| `EMAIL_FROM_NAME` | Sender name. | `SITE_NAME` |

What is sent:

- Password reset (Users): branded HTML plus a text part, subject "Reset your password for <site title>", link to `NEXT_PUBLIC_SERVER_URL` + `/admin/reset/<token>`, valid for 1 hour. Set `NEXT_PUBLIC_SERVER_URL` to the public URL or the link points at localhost.
- Form notifications: the "Emails" list on each form (Forms in the admin). The recipient is the form's "To"; the "From" is always replaced with `EMAIL_FROM_ADDRESS` so SPF/DKIM line up, and the visitor stays reachable through Reply-To. The seed's Contact form sends to `owner@example.test`: change it.
- A send failure is logged (message only) and never fails the request that triggered it. Form submissions are stored either way.
- Not sent yet: comment notifications (there is no "notify admin" setting; adding one needs a schema change).

Test locally without real mail: `docker run -p 1025:1025 -p 8025:8025 axllent/mailpit`, then `SMTP_HOST=localhost SMTP_PORT=1025` in `.env` and restart. Read the mail at http://localhost:8025.

Providers: Resend, Amazon SES, Mailgun, Postmark, SendGrid and Brevo all expose SMTP (host, port 587 or 465, a user and a password or API key as `SMTP_PASS`); use their SMTP details.

Deliverability: send from a domain you own and verify it with the provider. Publish the provider's SPF record and DKIM keys in DNS, and add a DMARC record (start with `v=DMARC1; p=none; rua=mailto:you@yourdomain`, tighten later). Without them reset mail often lands in spam or is rejected. Keep `EMAIL_FROM_ADDRESS` on that domain.

## Caches

- Redirects: `src/proxy.ts` caches the redirect map for 5 s in memory and `unstable_cache` for up to 60 s. Edits in the admin clear it immediately; edits made outside the Next server (scripts, direct SQL) show up within about 60 s.
- Scheduled publishing and the feed importer need the jobs queue to run: a long-running process (`jobs.autoRun`, once a minute) or, on Vercel, the cron in `vercel.json` (see [Jobs on Vercel](#jobs-on-vercel)). A stopped server publishes and imports nothing until it is back.

- Site settings, both menus, appearance and the themes global are cached across requests with `unstable_cache` and the tags `site-settings`, `menus`, `appearance-settings`, `themes` (`src/utilities/cacheTags.ts`). `src/cacheRevalidation.ts` adds `afterChange`/`afterDelete` hooks that call `revalidateTag`, including menu-target changes from posts, pages, categories and tags (slug, title, status, path). Draft mode bypasses the cache. Edits made outside the Next server (scripts, direct SQL) are not seen until the cache is cleared or the server restarts.

- Analytics results are cached for 5 minutes with the tags `analytics` and `analytics:<widget>` (`src/analytics/server.ts`); the Refresh button on Analytics clears them. Provider errors are never cached.

## Jobs on Vercel

`jobs.autoRun` needs a long-running Node process, so it does nothing on Vercel. `vercel.json` therefore has a cron (daily at 06:00 UTC: the Hobby plan allows nothing more frequent) that calls `GET /api/payload-jobs/run?allQueues=true`. That endpoint first queues the scheduled tasks that are due (the feed importer's `queueDueFeeds`), then runs every queue, including the `default` queue where scheduled publish/unpublish jobs wait.

- Set `CRON_SECRET` (any long random string) in the Vercel project's environment variables. Vercel then sends `Authorization: Bearer $CRON_SECRET` with each cron call. `jobs.access.run` accepts an administrator session or that exact header (constant-time comparison). With `CRON_SECRET` unset, only administrators can call the endpoint and the cron gets a 401.
- Side effect: scheduled publish now works on Vercel too, but only when the daily cron runs (it runs every minute only on a long-running server).
- Hobby rejects crons more frequent than daily at deploy time. On Pro, change the schedule in `vercel.json` to `*/15 * * * *`; on Hobby, an external scheduler can call the URL more often (curl with the Bearer header).
- Self-hosted without autoRun (for example several instances): `curl -H "Authorization: Bearer $CRON_SECRET" "$SITE/api/payload-jobs/run?allQueues=true"` from system cron does the same.
- Feeds: [feeds.md](feeds.md).

## Analytics

- Off by default. `ANALYTICS_PROVIDER=demo` shows sample data built from the posts (nothing is stored or sent); `posthog` forwards events and queries PostHog. Env is read at boot: restart after changing it. Setup and env table: [docs/analytics.md](docs/analytics.md).
- Collection goes through `POST /next/events` on this server, which forwards to PostHog after the response (`after()`). A PostHog outage costs events, never page loads; failures are logged as `[analytics] ...`.
- Reporting: the dashboard runs about 20 small HogQL queries on a cold cache (PostHog allows 240/min and 2400/h per key, 3 concurrent; the adapter runs at most 3 at once). A 429 shows "Rate limited" on the affected widgets only.
- GeoIP needs the visitor IP: behind a proxy set `TRUST_PROXY_HEADERS=true`. Without it events are sent with GeoIP disabled and Traffic locations stays empty.
- The rate limiter of the endpoint is in memory per process (60 requests/min per IP, 600/min shared when the IP is unknown).

## Secrets

- Rotate `PAYLOAD_SECRET`: set the new value and restart. All sessions and API tokens are invalidated, so everyone logs in again, and password-protected post cookies stop working. Passwords are stored hashed independently of the secret, so users keep their passwords.
- `PREVIEW_SECRET` signs preview links; rotating it only breaks open preview tabs.
- `POSTHOG_PERSONAL_API_KEY` can read every event of the project: give it only the "Query: read" scope for this project, keep it server-side (it never reaches the browser) and rotate it in PostHog if it leaks. The project key (`phc_`) is not a secret.
- Keep `.env` out of git. `.env.example` has placeholders only.

## Routine

- `npm audit` weekly and before upgrades. `npm audit fix` without `--force`; review anything that bumps Payload or Next, which are pinned together on purpose (3.94.2).
- Before upgrading: take a backup, then run `npm run test:int`.

## Performance

Status: all three items below are implemented (cross-request caching, post indexes declared on the fields, per-request `getCurrentUser()` and cached reusable-block lookups). The text is the original analysis.

Reviewed `src/frontend/data/*`, the root layout and the theme block renderers. The root layout already shares one cached `loadChrome()` (site settings plus both menus, 3 queries in parallel), plus one `appearance-settings` and one `themes` global read, per request. Those are cheap but uncached across requests: every page view runs about 5 small queries before the page's own content.

Top three, by impact:

1. **Cache the global/chrome reads across requests.** Site settings, both menus, appearance and the active theme are read on every request though they change rarely. Wrap them in `unstable_cache` (or `use cache`) with a tag, and call `revalidateTag` from `afterChange` hooks of those globals/menus. Saves about 5 queries per page view and is the largest win for a blog that is mostly anonymous traffic. It also pairs with caching the rendered posts list the same way.
2. **Add indexes for the hot post filters.** Indexes are declared with `index: true` on the fields (there are no migrations); `publishedAt`, `visibility` and `sticky` are the hot filters. The homepage, archives, feeds and sitemap all filter `_status = published` and sort by `-sticky, -publishedAt` (an in-memory sort over all published posts). Add `index: true` to `publishedAt`, `visibility` and `sticky` in `src/collections/Posts.ts`; MongoDB builds the index on next start, no migration needed. A compound index on `(_status, publishedAt)` is better still. Comments are fine: `post` and `status` are indexed and the query filters on both, which is cheap at blog scale.
3. **Remove repeated per-request work in the post page.** (a) `src/app/(frontend)/posts/[slug]/page.tsx` re-reads `site-settings` (line 83) although `loadChrome()` already returns `settings` in the same request; reuse it. (b) `payload.auth({ headers })` runs separately in `getViewer`, the admin bar and the comments section (each does JWT verification plus a user lookup); wrap it in a React `cache()` helper so it runs once. (c) `ReusableBlockRenderer` does one `find` per reusable-block instance (an N+1 when a post embeds several, or the same pattern repeatedly); wrap `loadReusablePattern` in `cache()` keyed by id and draft flag.

Other notes: `findCategoryTree` issues one query per tree level (fine for shallow trees); `searchContent` fetches up to 500 rows per collection and merges in memory, so deep search pages are slow and there is no full-text index; comments load up to 1000 approved rows per post unpaginated; `sitemap` and `robots` are `force-dynamic`, so crawlers cause DB reads each time (a short `revalidate` is enough).

## Media storage (S3)

Local development stores uploads in `./media`. Serverless hosts such as Vercel have no durable disk, so set `S3_BUCKET` (plus `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`) and the `media` collection stores its files in S3 instead (`@payloadcms/storage-s3`, wired in `src/payload.config.ts`). Any S3-compatible service works through `S3_ENDPOINT` (Cloudflare R2: `https://<account>.r2.cloudflarestorage.com`, `S3_REGION=auto`; MinIO: also `S3_FORCE_PATH_STYLE=true`).

- The bucket stays private. Files are served through Payload at `/api/media/file/<name>`, so the URLs stored in the database never change and access rules still apply.
- The IAM user needs `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` on `arn:aws:s3:::<bucket>/*` and `s3:ListBucket` on the bucket.
- Object keys are the file names (including the generated size variants).
- Moving existing files: `npx tsx scripts/upload-media-to-s3.ts` uploads everything in `./media` (set `MEDIA_DIR` to use another folder). Re-running is safe.
- Backups: enable bucket versioning in S3; MongoDB backups (see above) do not include media files.
- Browser uploads (`clientUploads: true`): Vercel caps request bodies at 4.5 MB, so with `S3_BUCKET` set the admin uploads files (including custom ad videos, up to 50 MB) straight from the browser to the bucket with a presigned URL; Payload then only receives the small metadata request. Local disk uploads (no `S3_BUCKET`) are unaffected. The bucket needs a CORS rule allowing `PUT` from the site origin(s), or uploads fail in the browser with a CORS error:

  ```json
  [
    {
      "AllowedOrigins": ["https://your-site.example", "https://*.vercel.app"],
      "AllowedMethods": ["PUT"],
      "AllowedHeaders": ["*"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3000
    }
  ]
  ```

  List every origin you upload from (production domain, preview domains, `http://localhost:3000` for local development against S3).

- What is checked for a browser upload (verified in `@payloadcms/storage-s3` 3.94.2 and `payload` 3.94.2):
  1. Before signing, the storage plugin's signing endpoint (signed-in users only, `clientUploads` access) rejects a declared size over `upload.limits.fileSize` (50 MB, `src/payload.config.ts`) and a filename or MIME type that is not valid (a malformed MIME type, or SVG/XML, which must go through Payload). It does not compare the MIME type with the Media `mimeTypes` list at this point.
  2. The URL it signs includes the declared `content-length` and `content-type`, valid for 10 minutes, and `If-None-Match: *` (an existing object is never overwritten). S3 therefore refuses a body whose length differs from the declared (limit-checked) size or a different content type.
  3. When the form is saved, Payload fetches the object back from the bucket, streams it to a temporary file (disk, not memory) and runs its normal checks on it: the Media `mimeTypes` list (images, MP4, WebM), compared with the file type detected from the file's bytes, then image processing for images. (The server downloads the whole object because the Media collection has a `mimeTypes` list.) A file that fails is rejected with an error and no Media document is created.
- Consequences of that design:
  - The server downloads every uploaded object once more to check it. For a 50 MB video that is about 50 MB of transfer from the bucket on each save and a few seconds of function time (disk use in the function's temp directory, normally `/tmp` on Vercel); make sure the function time limit of your Vercel plan covers it. Memory is not the issue because the body is streamed.
  - **Objects that were uploaded but then rejected (wrong type, failed validation), or never saved (tab closed, form abandoned), stay in the bucket.** Payload does not delete them. Add an S3 lifecycle rule that cleans up the strays, for example "expire incomplete multipart uploads after 1 day" (covers aborted uploads) together with a periodic report or script that lists keys with no Media document. The bucket has no per-prefix separation for strays today, so do not use a blanket expiry rule on the whole bucket: it would delete real media.
  - The size and type limits are therefore enforced; the Media description still tells editors the 50 MB limit so they do not hit it.
- Cache headers: files are served through the function at `/api/media/file/<name>`. The Media collection sets `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` on them (`upload.modifyResponseHeaders`, `src/utilities/mediaCache.ts`), on full (200), range (206) and not-modified (304) responses alike, so video seeking still works; an unsatisfiable range (416) is not cached. Media read is public, so `public` is correct. Replacing or deleting a file can leave the old copy in browsers and the CDN for up to a day (a week while revalidating). Payload gives a re-uploaded file with the same name a new numbered name, so a normal re-upload is not affected; only an in-place replacement of the same document's file is.

### Local MinIO

Development uses a dedicated MinIO instead of AWS: `npm run minio` starts it (API `:9100`, console `:9101`, data in `.data/minio`, root credentials from `.data/minio.env`; both are gitignored). Create the bucket and a bucket-limited user once with `mc` (bucket `ooo-media`, policy allowing Get/Put/DeleteObject on `ooo-media/*` and ListBucket), then set in `.env`: `S3_BUCKET=ooo-media`, `S3_ENDPOINT=http://127.0.0.1:9100`, `S3_FORCE_PATH_STYLE=true`, `S3_REGION=us-east-1` and the user's keys. Moving to AWS S3 is an env-only change: set the real bucket, region and keys and drop `S3_ENDPOINT` and `S3_FORCE_PATH_STYLE`. Tests force `S3_BUCKET` empty, so they never touch object storage.

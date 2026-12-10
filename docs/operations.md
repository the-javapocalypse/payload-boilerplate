# Operations

Local and self-managed operations for the SQLite database and uploaded media. Deployment is out of scope for now.

## Backups

The database is one SQLite file (`DATABASE_URL`, default `./ooo.db`); uploads live in `media/`. Both are gitignored.

```bash
scripts/backup-db.sh                       # DB from DATABASE_URL/.env, into ./backups
scripts/backup-db.sh ooo.db /path/to/dir   # explicit
KEEP_DAYS=30 scripts/backup-db.sh          # retention (default 14 days)
```

The script uses `sqlite3 .backup`, which is an online, consistent copy and is safe while the site is running (a plain `cp` is not once WAL is on). It checks `PRAGMA integrity_check` on the copy, gzips it as `<name>-YYYYMMDD-HHMMSS.db.gz` and deletes files older than `KEEP_DAYS`. Schedule it with cron, for example `0 3 * * * cd /path/to/app && scripts/backup-db.sh`. Copy the result off the machine. `backups/` is gitignored.

For continuous replication, Litestream can stream the WAL to object storage (requires WAL mode, see below). It complements, not replaces, the periodic file backup.

Always back up before `npm run migrate` on data you care about (see [database.md](database.md)).

### Media

`media/` holds the originals and generated sizes. Back it up with `rsync -a media/ <dest>/media/` or a tarball, taken at about the same time as the DB backup. A DB row without its file gives a broken image; a file without a row is just unused.

## Restore

1. Stop the app.
2. `gunzip -k backups/ooo-<stamp>.db.gz`
3. Move the current DB aside (`mv ooo.db ooo.db.broken`, and remove any `ooo.db-wal`/`ooo.db-shm`), then put the restored file at the `DATABASE_URL` path.
4. `npm run migrate:status` (run `npm run migrate` if a newer migration is pending).
5. Restore `media/` if needed, then start the app.

Rehearse on a copy first: `DATABASE_URL=file:/tmp/copy.db npm run migrate:status`.

## SQLite: WAL mode

By default Payload leaves SQLite in rollback-journal mode (`journal_mode=delete`), where a second writer (a script, a second process, a long request) can hit `SQLITE_BUSY`. WAL lets readers and one writer work at the same time.

Tested on a copy of `ooo.db`: after `sqlite3 copy.db "PRAGMA journal_mode=WAL;"` (persistent, stored in the file), `payload migrate:status` and a Payload local-API find plus update worked, and `PRAGMA integrity_check` returned `ok`. Side files `*-wal` and `*-shm` appear next to the DB (already gitignored). Keep them with the DB when copying a live file; prefer `scripts/backup-db.sh`.

Two ways to enable it:

- One-off, persistent: `sqlite3 ooo.db "PRAGMA journal_mode=WAL;"`.
- In config (done, `src/payload.config.ts`): `sqliteAdapter({ ..., wal: true, busyTimeout: 5000 })`. The adapter checks and enables WAL on connect and sets `busy_timeout`. `wal: true` uses `synchronous=FULL` and a 64MB journal limit.

WAL needs a local filesystem (not NFS). SQLite is still single-writer: one app process is the supported setup.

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
- Scheduled publishing needs a long-running process (`jobs.autoRun`, once a minute). A stopped server publishes nothing until it is back.

- Site settings, both menus, appearance and the themes global are cached across requests with `unstable_cache` and the tags `site-settings`, `menus`, `appearance-settings`, `themes` (`src/utilities/cacheTags.ts`). `src/cacheRevalidation.ts` adds `afterChange`/`afterDelete` hooks that call `revalidateTag`, including menu-target changes from posts, pages, categories and tags (slug, title, status, path). Draft mode bypasses the cache. Edits made outside the Next server (scripts, direct SQL) are not seen until the cache is cleared or the server restarts.

## Secrets

- Rotate `PAYLOAD_SECRET`: set the new value and restart. All sessions and API tokens are invalidated, so everyone logs in again, and password-protected post cookies stop working. Passwords are stored hashed independently of the secret, so users keep their passwords.
- `PREVIEW_SECRET` signs preview links; rotating it only breaks open preview tabs.
- Keep `.env` out of git. `.env.example` has placeholders only.

## Routine

- `npm audit` weekly and before upgrades. `npm audit fix` without `--force`; review anything that bumps Payload or Next, which are pinned together on purpose (3.94.2).
- Before upgrading: backup, `npm run migrate:status`, `npm run migrate`, run `npm run test:int`.

## Performance

Status: all three items below are implemented (cross-request caching, post indexes via migration `20261201_114001_perf_indexes`, per-request `getCurrentUser()` and cached reusable-block lookups). The text is the original analysis.

Reviewed `src/frontend/data/*`, the root layout and the theme block renderers. The root layout already shares one cached `loadChrome()` (site settings plus both menus, 3 queries in parallel), plus one `appearance-settings` and one `themes` global read, per request. Those are cheap but uncached across requests: every page view runs about 5 small queries before the page's own content.

Top three, by impact:

1. **Cache the global/chrome reads across requests.** Site settings, both menus, appearance and the active theme are read on every request though they change rarely. Wrap them in `unstable_cache` (or `use cache`) with a tag, and call `revalidateTag` from `afterChange` hooks of those globals/menus. Saves about 5 queries per page view and is the largest win for a blog that is mostly anonymous traffic. It also pairs with caching the rendered posts list the same way.
2. **Add indexes for the hot post filters.** The `posts` table has indexes on `slug`, `_status`, `deleted_at`, `author`, but not on `published_at`, `visibility` or `sticky`. The homepage, archives, feeds and sitemap all filter `_status = published` and sort by `-sticky, -publishedAt` (a filesort over all published posts). Add `index: true` to `publishedAt`, `visibility` and `sticky` in `src/collections/Posts.ts` and generate a migration (a composite `(_status, published_at)` is better still via a custom migration). Also add `index: true` on `pages.parent`-style fields that are filtered (pages has `parent` and `slug` already). Comments are fine: `post_id` and `status` each have an index, and the query is `post_id = ? AND status = 'approved'`, which SQLite serves from one of them at blog scale.
3. **Remove repeated per-request work in the post page.** (a) `src/app/(frontend)/posts/[slug]/page.tsx` re-reads `site-settings` (line 83) although `loadChrome()` already returns `settings` in the same request; reuse it. (b) `payload.auth({ headers })` runs separately in `getViewer`, the admin bar and the comments section (each does JWT verification plus a user lookup); wrap it in a React `cache()` helper so it runs once. (c) `ReusableBlockRenderer` does one `find` per reusable-block instance (an N+1 when a post embeds several, or the same pattern repeatedly); wrap `loadReusablePattern` in `cache()` keyed by id and draft flag.

Other notes: `findCategoryTree` issues one query per tree level (fine for shallow trees); `searchContent` fetches up to 500 rows per collection and merges in memory, so deep search pages are slow and there is no full-text index; comments load up to 1000 approved rows per post unpaginated; `sitemap` and `robots` are `force-dynamic`, so crawlers cause DB reads each time (a short `revalidate` is enough).

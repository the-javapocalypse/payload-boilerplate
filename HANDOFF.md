# Handoff

Current state of the Payload WordPress-style boilerplate ("Out Of Office" is the demo site). All work is merged into `main` (PR #1, `d378162`) and pushed. Start with [README.md](README.md); this file is what the README does not say.

## What exists

Payload 3.94.2, Next 16.4.6 (App Router), React 19, MongoDB (`@payloadcms/db-mongodb`, no schema migrations; see "Moved to MongoDB" below). Posts and pages (block bodies, drafts, scheduling, trash, sticky, private/password visibility), categories, tags, authors, archives, search, comments with moderation, form builder, redirects, RSS/sitemap/robots, roles, media sizes, WordPress-style admin (nav, dashboard, admin bar), and four themes switchable from Appearance > Themes: Base, Twenty Twenty-Five, Magazine and Out of Office (`ooo`). Details: README and `docs/` (`database`, `themes`, `seo`, `security`, `operations`, `out-of-office-design-language`).

## Moved to MongoDB (2026-12-11)

The project moved from SQLite plus versioned migrations to MongoDB. The sections "What this session did" and the migration list below are history and are superseded where they mention SQLite, `ooo.db`, WAL, migrations or `push: false`.

- Adapter: `mongooseAdapter({ url: process.env.DATABASE_URL })` in `src/payload.config.ts`. `DATABASE_URL` is a Mongo connection string in `.env` (never committed). IDs are now ObjectID strings.
- `src/migrations/`, `scripts/mark-baseline.ts` and the `migrate`, `migrate:create`, `migrate:status`, `db:mark-baseline` scripts are gone. Schema changes need no migration; if a field's data shape changes, write a one-off script under `scripts/` and back up first ([docs/database.md](docs/database.md)).
- Backups use `scripts/backup-db.sh` (mongodump) and `mongorestore` ([docs/operations.md](docs/operations.md)).
- Tests: `tests/setup/intDb.ts` uses a throwaway `ooo-int-test` database (override with `INT_DB_NAME`) on the cluster of `INT_DATABASE_URL` or `DATABASE_URL`; `tests/setup/global.ts` drops it at start and end.
- CI and `docker-compose.yml` run a `mongo:7` service. SQLite is not supported.
- Existing SQLite data is not carried over automatically; reseed or re-enter content.

## Custom ads and S3 uploads (2026-12)

- Custom ads (own images/videos as an alternative to Google) are documented in [docs/ads.md](docs/ads.md) and [docs/analytics.md](docs/analytics.md); the build plan is [docs/custom-ads-plan.md](docs/custom-ads-plan.md).
- `s3Storage` uses `clientUploads: true`: with `S3_BUCKET` set, the admin uploads files straight from the browser to the bucket with a presigned URL (Vercel caps request bodies at 4.5 MB, ad videos go up to 50 MB). **The bucket needs a CORS rule allowing `PUT` from every site origin (with `ETag` exposed)**, or uploads fail in the browser with a CORS error. Exact rule: [docs/operations.md](docs/operations.md). Local disk uploads (no `S3_BUCKET`) are unaffected. How it is checked (3.94.2, see operations.md): the signing endpoint refuses a declared size over `upload.limits.fileSize` or an invalid MIME type (and SVG/XML) before signing, signs `content-length`, and Payload re-downloads the object when the form is saved (to a temp file, so the time and transfer matter on Vercel for 50 MB videos, not memory) and checks it against the Media `mimeTypes` list. **Rejected or abandoned uploads stay in the bucket**: plan an S3 lifecycle rule or cleanup for orphaned objects. Media files carry `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` (`upload.modifyResponseHeaders`).

## Per-post ad settings (2026-12)

- Posts and pages have an **Ads** tab (`adOverrides` group, `src/collections/postAdsFields.ts`): No ads, or per position Site default / Off / Custom ads; admin/editor edit, others read-only. The tab is appended by `adsTabPlugin` in `payload.config.ts`, which must stay **after** `seoPlugin` (it relies on the SEO plugin's `tabbedUI` tabs field). Details and resolution order: [docs/ads.md](docs/ads.md) ("Ads on a single post or page", "Per-post overrides"); plan: [docs/per-post-ads-plan.md](docs/per-post-ads-plan.md).
- Regenerate types with `S3_BUCKET= npm run generate:types` so `_objectKey` does not appear.

## What this session did (history, SQLite era)

The goal was to turn a single blog into a reusable boilerplate that feels like WordPress to editors, with in-repo plug-and-play themes, staying on SQLite (superseded, see above). Work was planned by Opus and implemented by Sonnet subagents, one package at a time, each verified before the next.

- **Phase 0, foundations.**
  - Six project agents in `.claude/agents/`: `payload-schema`, `block-builder`, `theme-builder`, `admin-ux`, `frontend-qa` and `plugin-integrator`. See their README.
  - Versioned migrations, starting with a baseline that matched the existing `ooo.db`.
  - De-branding: defaults now come from `src/site.config.ts` and `SITE_*` env.
  - npm scripts, the Playwright e2e suite, and GitHub Actions CI.
- **Phase 1, content model.**
  - Roles (administrator, editor, author, contributor) with access functions in `src/access/`.
  - Author profiles and author relationships.
  - Hierarchical categories and tags.
  - Pages with parents and templates.
  - Site settings tabs for General, Reading (static front page, posts per page) and Discussion.
  - Post extras: sticky posts, visibility, scheduled publishing, trash, and media sizes and folders.
- **Phase 2, themes.**
  - A theme is a folder in `src/themes/<slug>/` with a data-only `manifest.ts` and a `theme.tsx`.
  - `scripts/themes-sync.ts` generates the registry. Child themes fall back to their parent, then to `base`.
  - Theme CSS is scoped under `html[data-site-theme]`.
  - Appearance > Themes is an admin view with live preview (a cookie, honoured in draft mode only) and Activate.
  - [docs/themes.md](docs/themes.md) is the authoring guide.
- **Phase 3, engagement and SEO.**
  - Comments: threaded, moderated, with honeypot and rate limit.
  - Contact forms.
  - Category, tag, author and date archives.
  - Search and pagination.
  - RSS feeds, sitemap, robots, search-engine visibility and redirects.
- **Phase 4, admin.**
  - WordPress-style nav groups, dashboard widgets and a front-end admin bar.
  - Embed, custom HTML and synced (reusable) blocks.
- **Phase 5, hardening.**
  - Security review fixes: field-level access, role scoping, a CSRF allowlist (`CSRF_ORIGINS`), security headers in `src/proxy.ts`, preview that requires login, and fail-fast on a missing `PAYLOAD_SECRET`.
  - [docs/security.md](docs/security.md) and [docs/operations.md](docs/operations.md), plus a backup script.
  - SQLite WAL mode (obsolete after the move to MongoDB).
  - Site chrome cached across requests with `unstable_cache` and tags, invalidated by `revalidateTag` in hooks (`src/cacheRevalidation.ts`).
  - Post indexes and a per-request `getCurrentUser()`.
- **Out of Office theme.** The user added `src/themes/ooo/` as a child of `base`, plus journal posts with hero images in the seed (`b0920fe`).

Verification at the end of Phase 5:

- tsc clean, and lint has 0 errors.
- `test:int` 212/212.
- e2e 43/43 in 3 consecutive runs.

Historical SQLite migrations (superseded, deleted; listed for context only), in order:

1. baseline
2. roles_and_authors
3. taxonomy
4. pages_and_settings
5. post_extras_media
6. themes_global
7. comments
8. forms
9. seo_redirects
10. blocks_extras
11. perf_indexes
12. home_blocks (hero, feature circles and latest posts blocks for pages and presets; `eyebrow` on cover banners)

## Working here

- npm only. Node 22.17 locally; npm warns that Payload wants 22.23.5, ignore it.
- `npm run dev` on :3000. Do not start a second dev server on `.next`. `predev` and `prebuild` run `themes:sync`, which regenerates `src/themes/registry*.generated.ts` (committed; CI fails if they drift).
- The Mongo database (`DATABASE_URL`) and `media/` hold the real local data (`media/` is gitignored). The content is demo data. Back up with `scripts/backup-db.sh` before data scripts ([docs/operations.md](docs/operations.md)).
- `payload generate:importmap` and the plain Payload CLI can exit 13 on Node 22.17; re-run.
- `curl` URLs with brackets need `curl -g` in zsh.
- Branding defaults: `src/site.config.ts` (env `SITE_*`). `onInit` runs an idempotent seed that only fills what is missing; it must never overwrite edits.
- A `next build` also runs `onInit` (seed) against `DATABASE_URL`.
- Stage explicit paths when committing; never commit `.env` (it holds the Mongo connection string).

## Gotchas that still apply

- **Header/footer paint.** The theme plugin paints every `header` and `footer` from `data-navbar-style` / `data-footer-style`. Do not set background, border, radius, shadow or blur on `.site-header` / `.site-footer`; keep the 645px column on the inner elements.
- **Responsive menu.** The header nav and search sit in `base/HeaderMenu` (`.site-menu-toggle` + `.site-menu-panel`, `display: contents` on desktop); every theme's `styles.css` ends with a per-theme breakpoint block driven by `--nav-*` variables. Never paint `.site-header` for the open panel; see `docs/themes.md`, "Responsive menu".
- **Theme imports.** The Payload config imports theme manifests only (`registry.manifests.generated.ts`). Importing theme components from config code creates a circular import.
- **Appearance defaults** are applied only by the "Apply recommended appearance" button, not on activation.
- **New post preview.** `generatePreviewPath` must always return a URL (`/posts/untitled`, plus `?id=` when known). In draft mode the post page falls back to `searchParams.id`. Public drafts 404.
- **Inline visual editor.** The scroll fix lives only in `src/app/(payload)/custom.scss` under `.pve-shell`. Plugin class names can change on upgrade; never edit `node_modules`.
- **Ads.** Google Ad Manager slots (GPT) from `src/ads/`, off until Ad settings has Enable and a GPT path; nothing ad related is output otherwise. The sidebar rail exists only in the single and archive templates, `--mast-depth` is measured from a sticky/fixed `.site-header` by `AdManager`, and `ads.css` is not theme scoped. The e2e spec runs in its own serial Playwright project with a stubbed `gpt.js` and must never hit Google. See `docs/ads.md`.
- **Light mode on dark presets.** The root layout forces a light palette when the light background is dark; Appearance has no versions, so `findGlobal` must not pass `draft: true`.
- **Site settings live preview** shows unsaved edits: the admin posts the form to the iframe, `SiteSettingsLivePreview` (draft mode only) sends it to `/next/preview-state`, which keeps whitelisted values in memory per administrator (5 min TTL, cleared on save) and `loadChrome` merges them in draft mode only. In-memory means single-node only. See `docs/themes.md`.
- **Appearance live preview** uses `pageCollection: 'posts'`, `pageSlug: 'home'` and `/next/preview`; Payload only calls the preview URL after the first save.
- **Caching.** Site settings, menus, Appearance and themes are cached across requests and invalidated by hooks. Edits made directly in the DB (outside Payload) do not clear the cache; restart the dev server.
- **Redirects** are cached up to 60 s in `src/proxy.ts`; edits made outside the Next server appear after that.
- **API requests with cookie auth need an `Origin` header** in the CSRF allowlist; scripts and tests must send it.
- **e2e**:
  - One shared test user and login are created in global setup, because parallel logins race on Payload's session array.
  - The suite needs the dev server's DB and sweeps its own leftovers (`e2e-` slugs and empty drafts).
  - The cache spec temporarily changes the site title. If a run is interrupted, reset it to "Out Of Office".
  - Do not run e2e while code is being edited.
- **Email** is env-driven (`src/email/`, see `docs/operations.md`): without `SMTP_HOST` mail is only logged. `payload.sendEmail` is bound at init, so tests that swap the adapter must replace both `payload.email` and `payload.sendEmail`. Comment notification mail is not wired because there is no notify setting yet (needs a schema change).
- **Home page is a Page.** `/` renders the Reading "homepage" (seeded **Home**, built from blocks) and the posts list lives at the Reading "posts page" (seeded **Journal**, `/journal`). `/home` redirects to `/` (307) except in draft mode. The seed only points Reading at them when it creates Home itself and Reading is still at its defaults. int tests that need the blog index at `/` must set Reading to `latestPosts` first (see `tests/int/app-pages.int.spec.ts`).
- **Pages in menus or Reading** were not hard-deletable under SQLite (foreign keys). Mongo has no such constraint, so a deleted page leaves a dangling reference; trash pages or unlink them first.
- **OOO header** is `position: fixed` and over-hero only for the `transparent` navbar style; see `docs/themes.md`, "OOO". Its scroll and hover motion is CSS plus `ooo/Motion.tsx`.
- **Next data cache survives restarts.** After DB edits made outside Payload (scripts, mongosh), stop the dev server, delete `.next/dev/cache/fetch-cache` and start it again; a plain restart still serves the cached theme, settings and menus.
- Presets (`/api/presets`) are 403 without login; the inline editor's add-block action uses Payload's default drawer.

- **Admin branding.** Logo and nav icon are `src/admin/brand/{Logo,Icon}.tsx` (SVG paths in `paths.ts`, `currentColor` so one component covers light and dark admin). Favicons, apple-touch icon and OG image are in `public/brand/` and wired through `admin.meta.icons`/`openGraph` in `payload.config.ts`. Rebuild raster assets with `node scripts/build-brand-assets.mjs`. The public site favicon still comes from Site settings.

- **Analytics** is core and env-driven (no schema): `ANALYTICS_PROVIDER=none|demo|posthog`, read at boot. The admin only talks to `src/analytics/service.ts`; PostHog lives in `src/analytics/providers/posthog/` and nowhere else (`tests/unit/analytics-architecture.spec.ts` fails otherwise). Collection is first-party (`POST /next/events`); the tracker is a lazy client chunk mounted by the root layout (anonymous, non-draft visitors only) and `TrackArticle` on the post route. Results are cached 5 min under the `analytics` tag (Refresh button). Headless browsers are treated as bots by the endpoint (204, dropped). See [docs/analytics.md](docs/analytics.md).

## Git housekeeping

- `phase-0-foundations` and `phase-1-content-model` exist only locally. Both are already contained in `main`, so they can be deleted.
- There is a stray local branch literally named `origin/main`. It makes `git rev-parse origin/main` print an ambiguity warning. Delete it with `git branch -d refs/heads/origin/main`.

## Deferred

- Deployment (Docker, reverse proxy, hosting) is out of scope by decision; no guide exists.
- Full-text search, comments pagination, widgets, multisite.

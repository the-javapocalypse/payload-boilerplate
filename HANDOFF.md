# Handoff

Current state of the Payload WordPress-style boilerplate ("Out Of Office" is the demo site). All work is merged into `main` (PR #1, `d378162`) and pushed. Start with [README.md](README.md); this file is what the README does not say.

## What exists

Payload 3.94.2, Next 16.4.6 (App Router), React 19, SQLite with versioned migrations (`push: false`, never change that). Posts and pages (block bodies, drafts, scheduling, trash, sticky, private/password visibility), categories, tags, authors, archives, search, comments with moderation, form builder, redirects, RSS/sitemap/robots, roles, media sizes, WordPress-style admin (nav, dashboard, admin bar), and four themes switchable from Appearance > Themes: Base, Twenty Twenty-Five, Magazine and Out of Office (`ooo`). Details: README and `docs/` (`database`, `themes`, `seo`, `security`, `operations`, `out-of-office-design-language`).

## What this session did

The goal was to turn a single blog into a reusable boilerplate that feels like WordPress to editors, with in-repo plug-and-play themes, staying on SQLite. Work was planned by Opus and implemented by Sonnet subagents, one package at a time, each verified before the next.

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
  - SQLite WAL mode.
  - Site chrome cached across requests with `unstable_cache` and tags, invalidated by `revalidateTag` in hooks (`src/cacheRevalidation.ts`).
  - Post indexes and a per-request `getCurrentUser()`.
- **Out of Office theme.** The user added `src/themes/ooo/` as a child of `base`, plus journal posts with hero images in the seed (`b0920fe`).

Verification at the end of Phase 5:

- tsc clean, and lint has 0 errors.
- `test:int` 212/212.
- e2e 43/43 in 3 consecutive runs.

Migrations in `src/migrations/` (all applied to the local `ooo.db`), in order:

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
- `ooo.db` and `media/` are the real local data and are gitignored. The content is demo data. Back up with `scripts/backup-db.sh` before migrations ([docs/operations.md](docs/operations.md)). Never use drizzle push.
- `payload migrate:create` needs a real terminal (pty). `payload generate:importmap`, `migrate` and the plain Payload CLI can exit 13 on Node 22.17; check `migrate:status` and re-run. The `migrate*` scripts already use the reliable form.
- `curl` URLs with brackets need `curl -g` in zsh.
- Branding defaults: `src/site.config.ts` (env `SITE_*`). `onInit` runs an idempotent seed that only fills what is missing; it must never overwrite edits.
- A `next build` also runs `onInit` (seed) against `DATABASE_URL`.
- Stage explicit paths when committing; never commit `.env` or `ooo.db`.

## Gotchas that still apply

- **Header/footer paint.** The theme plugin paints every `header` and `footer` from `data-navbar-style` / `data-footer-style`. Do not set background, border, radius, shadow or blur on `.site-header` / `.site-footer`; keep the 645px column on the inner elements.
- **Responsive menu.** The header nav and search sit in `base/HeaderMenu` (`.site-menu-toggle` + `.site-menu-panel`, `display: contents` on desktop); every theme's `styles.css` ends with a per-theme breakpoint block driven by `--nav-*` variables. Never paint `.site-header` for the open panel; see `docs/themes.md`, "Responsive menu".
- **Theme imports.** The Payload config imports theme manifests only (`registry.manifests.generated.ts`). Importing theme components from config code creates a circular import.
- **Appearance defaults** are applied only by the "Apply recommended appearance" button, not on activation.
- **New post preview.** `generatePreviewPath` must always return a URL (`/posts/untitled`, plus `?id=` when known). In draft mode the post page falls back to `searchParams.id`. Public drafts 404.
- **Inline visual editor.** The scroll fix lives only in `src/app/(payload)/custom.scss` under `.pve-shell`. Plugin class names can change on upgrade; never edit `node_modules`.
- **Light mode on dark presets.** The root layout forces a light palette when the light background is dark; Appearance has no versions, so `findGlobal` must not pass `draft: true`.
- **Site settings live preview** shows unsaved edits: the admin posts the form to the iframe, `SiteSettingsLivePreview` (draft mode only) sends it to `/next/preview-state`, which keeps whitelisted values in memory per administrator (5 min TTL, cleared on save) and `loadChrome` merges them in draft mode only. In-memory means single-node only. See `docs/themes.md`.
- **Appearance live preview** uses `pageCollection: 'posts'`, `pageSlug: 'home'` and `/next/preview`; Payload only calls the preview URL after the first save.
- **Table rebuild migrations cascade** into `_rels` tables. Count every `*_rels` table before and after, and follow the stash/restore pattern in `docs/database.md`.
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
- **Pages in menus or Reading cannot be hard-deleted** (`menus_rels.pages_id` and `site_settings.homepage_id/posts_page_id` have no ON DELETE action); trash them, or unlink them first.
- **OOO header** is `position: fixed` and over-hero only for the `transparent` navbar style; see `docs/themes.md`, "OOO". Its scroll and hover motion is CSS plus `ooo/Motion.tsx`.
- **Next data cache survives restarts.** After DB edits made outside Payload (scripts, sqlite), stop the dev server, delete `.next/dev/cache/fetch-cache` and start it again; a plain restart still serves the cached theme, settings and menus.
- Presets (`/api/presets`) are 403 without login; the inline editor's add-block action uses Payload's default drawer.

- **Admin branding.** Logo and nav icon are `src/admin/brand/{Logo,Icon}.tsx` (SVG paths in `paths.ts`, `currentColor` so one component covers light and dark admin). Favicons, apple-touch icon and OG image are in `public/brand/` and wired through `admin.meta.icons`/`openGraph` in `payload.config.ts`. Rebuild raster assets with `node scripts/build-brand-assets.mjs`. The public site favicon still comes from Site settings.

## Git housekeeping

- `phase-0-foundations` and `phase-1-content-model` exist only locally. Both are already contained in `main`, so they can be deleted.
- There is a stray local branch literally named `origin/main`. It makes `git rev-parse origin/main` print an ambiguity warning. Delete it with `git branch -d refs/heads/origin/main`.

## Deferred

- Deployment (Docker, reverse proxy, hosting) is out of scope by decision; no guide exists.
- Full-text search, comments pagination, widgets, multisite.

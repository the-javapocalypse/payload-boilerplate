# Handoff

Current state of the Payload WordPress-style boilerplate ("Out Of Office" is the demo site). Branch `phase-2-themes`. Start with [README.md](README.md); this file is what the README does not say.

## What exists

Payload 3.94.2, Next 16.4.6 (App Router), React 19, SQLite with versioned migrations (`push: false`, never change that). Posts and pages (block bodies, drafts, scheduling, trash, sticky, private/password visibility), categories, tags, authors, archives, search, comments with moderation, form builder, redirects, RSS/sitemap/robots, roles, media sizes, WordPress-style admin (nav, dashboard, admin bar), and three themes (Twenty Twenty-Five, Magazine, Base) switchable from Appearance > Themes. Details: README and `docs/` (`database`, `themes`, `seo`, `security`, `operations`).

## Working here

- npm only. Node 22.17 locally; npm warns that Payload wants 22.23.5, ignore it.
- `npm run dev` on :3000. Do not start a second dev server on `.next`. `predev` and `prebuild` run `themes:sync`, which regenerates `src/themes/registry*.generated.ts` (committed; CI fails if they drift).
- `ooo.db` and `media/` are the real local data and are gitignored. Back up with `scripts/backup-db.sh` before migrations ([docs/operations.md](docs/operations.md)). Never use drizzle push.
- `payload generate:importmap` and the plain Payload CLI can exit 13 on Node 22.17; re-run. The `migrate*` scripts already use the reliable form.
- `curl` URLs with brackets need `curl -g` in zsh.
- Branding defaults: `src/site.config.ts` (env `SITE_*`). `onInit` runs an idempotent seed that only fills what is missing; it must never overwrite edits.
- A `next build` also runs `onInit` (seed) against `DATABASE_URL`.

## Gotchas that still apply

- **Header/footer paint.** The theme plugin paints every `header` and `footer` from `data-navbar-style` / `data-footer-style`. Do not set background, border, radius, shadow or blur on `.site-header` / `.site-footer`; keep the 645px column on the inner elements.
- **New post preview.** `generatePreviewPath` must always return a URL (`/posts/untitled`, plus `?id=` when known). In draft mode the post page falls back to `searchParams.id`. Public drafts 404.
- **Inline visual editor.** The scroll fix lives only in `src/app/(payload)/custom.scss` under `.pve-shell`. Plugin class names can change on upgrade; never edit `node_modules`.
- **Light mode on dark presets.** The root layout forces a light palette when the light background is dark; Appearance has no versions, so `findGlobal` must not pass `draft: true`.
- **Appearance live preview** uses `pageCollection: 'posts'`, `pageSlug: 'home'` and `/next/preview`; Payload only calls the preview URL after the first save.
- **Table rebuild migrations cascade** into `_rels` tables; follow the stash/restore pattern in `docs/database.md`.
- **Redirects** are cached up to 60 s in `src/proxy.ts`; edits made outside the Next server appear after that.
- **e2e**: one shared test user and login created in global setup (parallel logins race on Payload's session array). The suite needs the dev server's DB; it sweeps its own leftovers. Do not run it against data you care about without a backup.
- **SQLite** defaults to rollback-journal mode; a second writer can hit `SQLITE_BUSY`. WAL was verified to work on a copy; enabling it in `src/payload.config.ts` (`wal: true, busyTimeout`) is recommended but not done. See [docs/operations.md](docs/operations.md).
- Presets (`/api/presets`) are 403 without login; the inline editor's add-block action uses Payload's default drawer.

## Deferred

- Deployment (Docker, reverse proxy, hosting) is out of scope for now; no guide exists. Standalone output was verified to run, but nothing was kept.
- No email adapter configured (mail is logged).
- Performance recommendations (cross-request caching of chrome/globals, post filter indexes, de-duplicating `auth` and settings reads, reusable-block N+1) are written up in `docs/operations.md` > Performance and not implemented.
- WAL mode in config, full-text search, comments pagination, widgets, multisite.

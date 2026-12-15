# Payload WordPress-style boilerplate

A reusable Payload CMS + Next.js starter for people who know WordPress: posts, categories, a media library, editable header/footer menus, site settings, theme controls, and a block-based post body with live preview and an inline visual editor. "Out Of Office" is the demo content and the default site name; everything is rebrandable from env vars and the admin.

## Stack

Payload 3.94.2, Next.js 16 (App Router), React 19, MongoDB (`@payloadcms/db-mongodb`; no schema migrations). Plugins: SEO, redirects, form builder, nested docs, menus, theme management (Appearance), presets, inline visual editor.

## Quick start

```bash
cp .env.example .env      # set PAYLOAD_SECRET and PREVIEW_SECRET; optionally SITE_NAME etc.
npm install
```

Set `DATABASE_URL` in `.env` to a MongoDB connection string (local `mongod`, `docker compose up mongo`, or Atlas; details in [docs/database.md](docs/database.md)). There is no migrate step.

```bash
npm run dev               # http://localhost:3000, admin at /admin
```

The first start seeds demo posts, categories, menus and site settings only where they are missing. It never overwrites edits. Use npm; pnpm is not supported here.

## Branding

`src/site.config.ts` holds the defaults (`SITE_NAME`, `SITE_TAGLINE`, `SITE_FOOTER_TEXT`, `SITE_LOCALE`, read from env). They are the fallbacks and first-run seed values. Editors change the live values in Globals > Site settings. Set the env vars before the first migrate/start of a new project; the Site settings field defaults are part of the schema baseline.

## Where editors change things

| Admin | What it controls |
| --- | --- |
| Collections > Posts | Block-based body, SEO tab, live preview, inline visual editor |
| Collections > Pages | Static pages with the same block body, SEO tab, live preview and inline editor. Pick a parent to nest pages (`/about/team`); the full path is built automatically. Template (default, full width, landing) and order are in the sidebar. Slugs such as `posts`, `admin`, `api`, `category`, `tag`, `author`, `search` are reserved. Contributors can save drafts but not publish |
| Posts > Categories, Tags | Names, slugs (auto-filled), descriptions, category parents; `/?category=<slug>` and `/?tag=<slug>` filter the homepage |
| Site > Menus | One Header and one Footer menu: links, dropdowns, headings |
| Globals > Site settings > General | Title, tagline, logo, site icon (favicon), footer text, admin link, tagline in header, timezone, date format (long, medium, short, ISO) and language, which drive every date on the site |
| Globals > Site settings > Reading | Homepage shows your latest posts, or a static page. With a static page you can also pick a Posts page, where the post list (and its `?category=` / `?tag=` filters) appears. Posts per page limits the list (pagination comes later) |
| Globals > Appearance | Colors, fonts, navbar and footer styles |
| Appearance > Themes | Pick, preview and activate a frontend theme (Twenty Twenty-Five, Magazine, Base). Write your own: [docs/themes.md](docs/themes.md) |
| Analytics (sidebar, administrators and editors) | Most read articles, trending, reading time and scroll depth, journeys, read-together, categories, interests, traffic sources and locations. Off until `ANALYTICS_PROVIDER` is set; `ANALYTICS_PROVIDER=demo` previews it with sample data ([docs/analytics.md](docs/analytics.md)) |

## Roles

Users have a `role`, mapped to WordPress. Only administrators can change roles; the first user created on a fresh install is an administrator, later users default to contributor.

| Role | Can do |
| --- | --- |
| Administrator | Everything: manage users and roles, edit and publish any post |
| Editor | Edit, publish and reassign any post |
| Author | Create, edit and publish their own posts only |
| Contributor | Create and edit their own posts as drafts; cannot publish |

Everyone can edit their own profile (display name, slug, bio, avatar) but not their role. Author profiles are publicly readable; email addresses are only visible to logged-in users. Access helpers live in `src/access/`.

## Post extras, scheduling, trash and media

- **Sticky**: a sticky post is listed first on the posts list.
- **Visibility**: Public, Private (logged-in users only; anonymous visitors get a 404 and it is left out of lists) or Password protected. A password post is listed as "Protected: <title>" with no excerpt, and its page shows a password form until the right password is entered (an httpOnly cookie scoped to that post, signed with `PAYLOAD_SECRET`; changing the password locks it again). The password field is only readable by logged-in users.
- **Scheduled publishing**: posts and pages have a Schedule publish option in the admin. It uses Payload's jobs queue, polled once a minute by `jobs.autoRun` in `src/payload.config.ts`. That needs a long-running Node server; on serverless hosts, disable `autoRun` and call the jobs run endpoint from a cron.
- **Trash**: deleting a post or page moves it to the trash (restorable from the admin) and removes it from the public site. A trashed item still holds its slug, as in WordPress.
- **Media**: uploads get thumbnail (300w), medium (768w), large (1280w) and og (1200x630 crop) sizes, a focal point, a crop tool, an optional caption and folders. Media uploaded before sizes existed has no size files; the site falls back to the original until it is re-uploaded.

## WordPress parity

| WordPress | Here |
| --- | --- |
| Posts, sticky, private, password-protected, scheduled, trash | Yes (see above) |
| Pages with parents and templates | Yes (Pages collection) |
| Categories, tags, authors, date archives | Yes (`/category/x`, `/tag/x`, `/author/x`, `/2026/12`) |
| Comments with moderation, threading, spam checks | Yes (Comments collection, Site settings > Discussion) |
| Contact forms | Yes (form builder plugin, form block) |
| Menus, widgets-style chrome | Menus yes; no widgets |
| Themes | Yes: Twenty Twenty-Five, Magazine, Base ([docs/themes.md](docs/themes.md)) |
| Customizer | Appearance global (colors, fonts, navbar/footer styles) with live preview |
| Media library | Yes: sizes, focal point, crop, folders |
| Roles | Administrator, Editor, Author, Contributor |
| SEO, sitemap, robots, RSS, redirects | Yes ([docs/seo.md](docs/seo.md)) |
| Search | Title and excerpt search (`/search`), not full text |
| Site stats (Jetpack) | Analytics view and Dashboard card; cookieless collection, PostHog or demo data ([docs/analytics.md](docs/analytics.md)) |
| Plugin marketplace, multisite, translations | No |

## Layout

- `src/payload.config.ts`: Payload config and plugins
- `src/collections/`, `src/globals/`, `src/blocks/`: schema
- `src/app/(frontend)/`: public routes; `src/app/(payload)/`: admin
- `src/frontend/`: data loaders (`data/`), comments, forms, admin bar, block rendering
- `src/themes/`: theme packages and the generated registry (`npm run themes:sync`)
- `src/admin/`: custom admin UI (dashboard, nav)
- `src/access/`, `src/utilities/`: roles and shared helpers
- `src/seed.ts`, `src/seedPatterns.ts`: idempotent demo content
- `src/site.config.ts`: branding defaults
- `scripts/`: `themes-sync`, `backup-db.sh` (mongodump), screenshot tools
- `tests/`: Vitest (`unit/`, `int/`) and Playwright (`e2e/`, shared `helpers/`); `docs/`: guides

## Scripts

`dev`, `build` (runs `themes:sync` first), `start`, `lint`, `generate:types`, `generate:importmap`, `themes:sync`, `test:int`, `test:e2e`, `test`. There is no migrate step. Deployment is out of scope for now.

## Testing

- `npm run lint` runs ESLint 9 with the native flat configs from `eslint-config-next`. Generated files are ignored.
- `npm run test:int` runs Vitest: pure-function tests in `tests/unit/` and Payload local API tests in `tests/int/`, against a throwaway MongoDB database (`ooo-int-test`, dropped by global setup) on the cluster from `INT_DATABASE_URL` or `DATABASE_URL`.
- `npm run test:e2e` runs Playwright against http://localhost:3000. It reuses a running server, otherwise starts `npm run dev` (`npm run start` when `CI` is set). A global setup creates one shared test user and logs in once; specs reuse that session. Locally it drives the system Chrome (`PW_CHANNEL` to change); with `CI=true` it uses Playwright's chromium (`npx playwright install chromium`).
- CI (`.github/workflows/ci.yml`) checks the theme registry is up to date, then typecheck, lint, int tests (against a mongo:7 service container), builds and runs e2e.

## Creating a new site from this boilerplate

1. Copy `.env.example` to `.env`; set `SITE_NAME`, `SITE_TAGLINE`, `SITE_FOOTER_TEXT`, `SITE_LOCALE` before the first start, and generate `PAYLOAD_SECRET` and `PREVIEW_SECRET` (for example `openssl rand -hex 32`).
2. `npm install`, `npm run dev`; create the first user at `/admin` (it becomes the administrator).
3. Delete the demo posts, categories and media in the admin, and remove or edit the seed in `src/seed.ts` so it is not recreated on a fresh DB.
4. Pick a theme in Appearance > Themes and tune Appearance; edit menus and Site settings.
5. Set the `SMTP_*` and `EMAIL_FROM_*` variables in `.env` ([docs/operations.md](docs/operations.md#email)). Without `SMTP_HOST` mail is only printed to the log, so password resets and form notifications reach nobody.
6. Set `NEXT_PUBLIC_SERVER_URL` to the real site URL (preview, feeds and sitemap use it).
7. Set up backups ([docs/operations.md](docs/operations.md)).

## Docs

- [docs/database.md](docs/database.md): MongoDB connection, data scripts, backups
- [docs/themes.md](docs/themes.md): theme system and writing a theme
- [docs/seo.md](docs/seo.md): feeds, sitemap, robots, redirects
- [docs/security.md](docs/security.md): hardening, rate limiting, proxy headers
- [docs/operations.md](docs/operations.md): backups, restore, secrets, performance notes
- [docs/analytics.md](docs/analytics.md): analytics architecture, providers (PostHog, demo), privacy, metric definitions
- [docs/ads.md](docs/ads.md): Google Ad Manager ads: editor guide, placements, targeting, consent API, testing with the GPT stub
- [.claude/agents/README.md](.claude/agents/README.md): project subagents
- [HANDOFF.md](HANDOFF.md): current state and gotchas

Deployment (hosting, containers, reverse proxy) is out of scope for now and has no guide yet.

# Payload WordPress-style boilerplate

A reusable Payload CMS + Next.js starter for people who know WordPress: posts, categories, a media library, editable header/footer menus, site settings, theme controls, and a block-based post body with live preview and an inline visual editor. "Out Of Office" is the demo content and the default site name; everything is rebrandable from env vars and the admin.

## Stack

Payload 3.94.2, Next.js 16 (App Router), React 19, SQLite (`@payloadcms/db-sqlite`) with versioned migrations. Plugins: SEO, menus, theme management (Appearance), presets, inline visual editor.

## Quick start

```bash
cp .env.example .env      # set PAYLOAD_SECRET and PREVIEW_SECRET; optionally SITE_NAME etc.
npm install
```

Then pick the database case (details in [docs/database.md](docs/database.md)):

- Fresh database: `npm run migrate`
- Existing `ooo.db` that predates migrations: back it up, then `npm run db:mark-baseline`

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

## Layout

- `src/payload.config.ts`: Payload config and plugins
- `src/collections/`, `src/globals/`, `src/blocks/`: schema
- `src/app/(frontend)/`: public site; `src/app/(payload)/`: admin
- `src/migrations/`: versioned DB migrations
- `src/seed.ts`, `src/seedPatterns.ts`: idempotent demo content
- `src/site.config.ts`: branding defaults
- `tests/`: Vitest (int) and Playwright (e2e); `docs/`: notes

## Scripts

`dev`, `build`, `start`, `lint`, `generate:types`, `generate:importmap`, `migrate`, `migrate:create`, `migrate:status`, `db:mark-baseline`, `test:int`, `test:e2e`, `test`. In production run `npm run migrate` before `npm run start`. `docker-compose.yml` runs the dev setup on SQLite with a persisted volume.

## Testing

- `npm run lint` runs ESLint 9 with the native flat configs from `eslint-config-next`. Generated files (`payload-types.ts`, `importMap.js`, `src/migrations/*`) are ignored.
- `npm run test:int` runs Vitest: pure-function unit tests in `tests/unit/` and Payload local API tests in `tests/int/`. A global setup creates a throwaway SQLite file in the OS temp dir and runs the migrations on it, so `ooo.db` is never touched.
- `npm run test:e2e` runs Playwright against http://localhost:3000. It reuses a server that is already running, otherwise starts `npm run dev` (`npm run start` when `CI` is set). Locally it drives the system Chrome (`channel: 'chrome'`); set `PW_CHANNEL` to change that, or `CI=true` to use Playwright's own chromium (`npx playwright install chromium`). Admin specs create and delete a dedicated user (`e2e-test-user@example.test`) and remove the empty draft that "create new post" autosaves; the demo content and the real admin user are not modified.
- CI (`.github/workflows/ci.yml`) runs typecheck, lint, int tests, then migrates a fresh `ci.db`, builds, and runs the e2e suite.

## More

- [docs/database.md](docs/database.md): migrations, baseline, backups
- [.claude/agents/README.md](.claude/agents/README.md): project subagents
- [HANDOFF.md](HANDOFF.md): behaviors that are easy to break

## Roadmap

Phase 0 foundations (migrations, boilerplate hygiene), then pages and blocks, themes, admin UX, QA, and plugin hardening. See the project plan for details.

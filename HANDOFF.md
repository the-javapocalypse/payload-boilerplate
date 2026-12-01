# Out Of Office handoff

Session handoff for the Payload blog in this folder. Last pushed commit on `main` is `409b0b3` at https://github.com/the-javapocalypse/payload-boilerplate. This file is not in that commit yet.

## What this is

"Out Of Office" (`ooo`) is a personal blog: Payload CMS 3.94.2, Next.js 16.4.6 (App Router), React 19.2.9, SQLite. The public site follows a Twenty Twenty-Five style reading column (about 645px). Colors and fonts come from Appearance. Header, footer, and menus are edited in the admin.

The local dev server is `npm run dev` on http://localhost:3000. Use npm. pnpm is not usable from this machine. Node is v22.17.0; npm warns that Payload wants 22.23.5. Ignore that warning. Do not start a second dev server if one is already running.

## Run it

```bash
cp .env.example .env   # then set real secrets; never commit .env
npm install
npm run dev
```

`.env.example` names `DATABASE_URL` (`file:./ooo.db`), `PAYLOAD_SECRET`, `PREVIEW_SECRET`, and `NEXT_PUBLIC_SERVER_URL` (`http://localhost:3000`). Do not print the real secret values.

The SQLite file `ooo.db` is gitignored. It is the real local database: admin user, media, posts, menus, and site settings. Do not delete it, and do not commit it. The GitHub repo is public. A backup from the menu migration is at `/tmp/ooo-backup-1796110847.db`.

`sqliteAdapter` has `push: false`. Leave it false. Schema changes now go through versioned migrations in `src/migrations/` (`npm run migrate:create`, `npm run migrate`, `npm run db:mark-baseline` for a pre-migration DB). See `docs/database.md`. The hand-applied SQL procedure that used to be here is superseded. Branding defaults live in `src/site.config.ts` (env: `SITE_NAME`, `SITE_TAGLINE`, `SITE_FOOTER_TEXT`, `SITE_LOCALE`). `npx payload generate:importmap` can exit 13 on Node 22.17; re-run it.

Local row counts after the menu work: posts 6, users 1, categories 3, `_posts_v` 12, media 7, presets 6, menus 2, site_settings 1. Post 6 is an empty user-created draft (no title, no slug). Do not delete it. Published slugs: `the-monday-that-never-started`, `a-desk-with-a-view-in-kyoto`, `three-cafes-that-will-let-you-stay`, `what-to-pack-when-the-trip-is-the-office`. Draft slug `the-train-from-porto` is 404 to the public.

## Where editors change things

| Admin | What it controls |
| --- | --- |
| Collections > Posts | Body is a blocks field (`layout`). Legacy Lexical `content` is hidden and only a fallback. SEO tab from `@payloadcms/plugin-seo`. Live preview and the inline visual editor. |
| Collections > Categories | Names and slugs. Header links of type Document point here. `/?category=<slug>` filters the homepage. |
| Site > Menus | `@extantape/payload-plugin-menu` v0.1.1. One Header menu and one Footer menu. Drag to reorder. Entries are links, dropdowns, or section headings inside a dropdown. A link is a site page (Home), a post, a category, or a URL. Footer dropdowns render as columns. The plugin is new and small; the `menus` collection can be replaced if it breaks. |
| Globals > Site settings | Site title, tagline, logo (Media), footer text, show admin link, show tagline in the header. |
| Globals > Appearance | `@kilivi/payloadcms-theme-management`. Theme, colors, fonts, navbar style (solid, transparent, blur, floating, minimal), footer style (standard, minimal, dark, gradient top, full colour). Unsaved form values reach the preview through `ThemeLivePreviewSync` while draft mode is on. |

Seeded chrome, created only when missing: title "Out Of Office", tagline "Notes from working somewhere else.", footer text "© Out Of Office", admin link on, tagline hidden in the header. Header links: Home plus Field notes, City guides, Desk setup. Footer: one Explore dropdown with those same links.

## Public template

`src/app/(frontend)/layout.tsx` loads site settings and the two menus (`src/frontend/data/chrome.ts`), resolves the active theme (`src/themes/resolve.ts`, see `src/themes/README.md`) and renders its `Layout`, a full-width `header.site-header` and `footer.site-footer` (markup in `src/themes/base/Layout.tsx`, look in `src/themes/twentyfive/styles.css`). The words sit in `.site-header-inner` and `.site-footer-inner` (max-width 645px). `src/menus.ts` maps post documents to `/posts/<slug>` and categories to `/?category=<slug>`. `src/themes/base/SiteNav.tsx` renders both bars. Dropdowns are disclosures.

Do not set background, border, radius, shadow, or blur on `.site-header` or `.site-footer`. The theme plugin paints every `header` and `footer` from `data-navbar-style` and `data-footer-style`, including `!important` color rules for dark and full-colour footers. An earlier pass forced those bars into the 645px column and cancelled the plugin, which is why a full-colour footer looked like a narrow blue box.

`body` is a column flex with `min-height: 100vh`, and `main` grows, so a short article keeps the footer on the bottom edge of the window. Longer pages still scroll to the footer.

The homepage keeps a visually hidden `h1.index-title` whose text is the site title. `tests/e2e/frontend.e2e.spec.ts` expects the first `h1` text to equal the Site settings title (read from `/api/globals/site-settings`, falling back to `siteConfig.name`). The visible name is the header link.

## Behavior that is easy to break

- **New post preview.** `generatePreviewPath` must always return a URL. An empty slug uses `/posts/untitled`, and a known id is appended as `?id=`. The post page, in draft mode, resolves `searchParams.id` (a Promise on Next 16) when the slug lookup fails. An empty draft shows "Start typing a title to see your post here" and still mounts `RefreshRouteOnSave` and `VisualEditing`. Public drafts 404. Slugs are filled from the title only when the slug field is empty.
- **Visual editor scroll.** `payload-inline-visual-editor` starts with the layout panel collapsed and clips the sidebar. The fix is only in `src/app/(payload)/custom.scss`, scoped under `.pve-shell`: the form is a column flex child, the main column scrolls, the panel stays open, and the Show/Hide layout button is hidden. Do not edit the plugin in `node_modules`. Class names come from the plugin and Payload 3.x, so an upgrade can break this.
- **Light mode on a dark preset.** Neon Cyberpunk defines the same dark background for light and dark. `src/app/(frontend)/layout.tsx` forces a light palette when the chosen mode is light and the light background's luminance is under 0.4. `allowColorModeToggle` is false because the site has no visitor toggle; otherwise `InitTheme` follows `localStorage` or the system. Auto still follows the system. Appearance has no versions, so `findGlobal` must not pass `draft: true`.
- **Appearance live preview.** The plugin skips a custom preview URL if `find` on `pageCollection` throws. There is no `pages` collection, so the config sets `pageCollection: 'posts'` and `pageSlug: 'home'`, and the URL returns `/next/preview?path=/&previewSecret=...`. The preview route checks the secret, authenticates, enables draft mode, and redirects. Same-origin draft cookies work. Payload does not call the preview URL until the document has been saved once.
- **Patterns.** The body is a blocks field, not one Lexical field. Blocks live in `src/blocks/` (Text, Image, Pull quote, Callout, Two columns, Gallery, Intro, Cover banner, Call to action) and render through `src/frontend/RenderLayout.tsx` (wrapper) and the theme's block renderers (`src/themes/base/blocks/index.tsx`). Six presets were seeded by name via `@focus-reactive/payload-plugin-presets`, with wireframe PNGs in Media. `/api/presets` is 403 without a logged-in user. The inline editor's add-block action still uses Payload's default drawer, so presets show on the admin blocks field, not inside that drawer.
- **Homepage category/tag filters** are `/?category=<slug>` and `/?tag=<slug>` (posts have `categories` and `tags`, both hasMany) in `src/app/(frontend)/page.tsx` and `src/frontend/data/posts.ts`.

## Schema history (superseded procedure)

The notes below are history from before migrations existed; do not repeat the manual SQL steps.

Adding presets could not use interactive drizzle push. Tables were rebuilt with `INSERT … SELECT`, existing indexes were skipped, and `payload_locked_documents_rels` was rebuilt so `presets_id` could be added. Menus were safer: Drizzle's diff produced 20 statements and no data-loss warning. Those created `menus`, `menus_items`, `menus_items_children`, `menus_rels`, and `site_settings`. `menus_id` was added with `ALTER TABLE`. `payload_preferences_rels` was left unchanged. The dev log may still show `no such column: menus_id` and `no such table: site_settings` from the reload that happened before those statements ran. Requests after the alter are 200s.

`onInit` calls `seed`. The running dev server does not re-run `onInit` on a hot reload, so a one-off seed process was used. A second run does not duplicate rows. Seed must stay idempotent and must not overwrite edits.

## Checks that already passed

`npx tsc --noEmit -p tsconfig.json` exits 0. `/`, `/posts/the-monday-that-never-started`, `/?category=field-notes`, `/admin`, `/admin/collections/menus`, and `/admin/globals/site-settings` return 200. On a 1280px-wide window the header and footer are 1280px wide and the inner column is 645px. On a 1400px-tall window the short cafe article's footer ends at the bottom of the viewport. Playwright's downloaded Chromium is not installed; measuring with `channel: "chrome"` works. `curl` URLs that contain brackets need `curl -g` in zsh.

## Left alone on purpose

No second theme or menu plugin. Navbar and footer look stay in Appearance. Menu content stays in Site > Menus. The footer admin link is the Site settings checkbox, not a menu item. Git history starts at `409b0b3`. Local `main` may not have an upstream set even though that commit is on `origin/main`. `.env` and `ooo.db` are not in the repo.

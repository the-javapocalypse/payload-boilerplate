# Writing a theme

Themes work like WordPress themes. Two layers:

- **Theme = code.** Templates, components and CSS in `src/themes/<slug>/`. Switching theme swaps the markup and layout of the public site.
- **Appearance = data.** Colours, fonts, navbar and footer style, edited in the admin (Appearance, powered by `@kilivi/payloadcms-theme-management`). A theme never owns these; it can only suggest defaults.

Themes never load data and never change the database schema. Core loads posts, pages and chrome and hands every template typed props. Route files under `src/app/(frontend)` are thin loaders that call the resolved theme's templates.

## Folder layout

```
src/themes/
  contract.ts                 defineTheme() and every prop type
  resolveTheme.ts             pure child -> parent -> base resolution
  resolve.ts                  getActiveTheme() (cached per request)
  manifests.ts                pageTemplateOptions() / themeOptions() over manifests (no React)
  registry.manifests.generated.ts GENERATED: slug -> manifest (metadata only; Payload config safe)
  registry.generated.ts       GENERATED: slug -> full theme (manifest + components; frontend only)
  registry.styles.generated.ts GENERATED: imports every styles.css
  base/                       minimal parent of every theme
  twentyfive/                 645px reading column, only adds styles.css
  magazine/                   editorial demo theme (layout, home, single, block, page template)
    manifest.ts               pure metadata (defineThemeManifest): NO React/component imports
    theme.tsx                 components (default export of defineTheme(manifest, {...}))
    Layout.tsx  blocks.tsx  templates/*.tsx  styles.css
public/themes/<slug>/screenshot.png   800x600 card image
```

The folder name is the slug. A theme has two files: `manifest.ts` (pure data) and `theme.ts` or `theme.tsx` (components, imports its manifest).

**Why two files:** components import `@/payload.config` (e.g. the form block), and the config imports collections and globals that need theme metadata (page template options, the theme select, admin endpoints). If those read the component registry, the import cycle breaks at load time. So the Payload config, collections, globals, endpoints and admin views may only import `registry.manifests.generated.ts` / `manifests.ts`; only the frontend imports `registry.generated.ts`. A unit test guards this: `manifest.ts` must not import React, components or the config.

## Contract reference

`defineThemeManifest({...})` takes a `ThemeManifest` and `defineTheme(manifest, { Layout, blocks, templates })` takes the components (`src/themes/contract.ts`). Manifest fields:

| Field | Type | Notes |
| --- | --- | --- |
| `slug` | `string` | Must equal the folder name. |
| `name`, `description`, `version` | `string` | Shown in Appearance > Themes. |
| `parent` | `string?` | Parent slug. Anything you omit falls back to it, then to `base`. |
| `screenshot` | `string` | Public path, `/themes/<slug>/screenshot.png`. |
| `supports` | `{ comments: boolean; sidebar: boolean; menus: ('header' \| 'footer')[]; search?: boolean }` | Declares capabilities. `search` shows the header search form (`<SearchForm>` from `base/SearchForm`); default false, inherited from the parent when unset. |
| `Layout` | `ComponentType<LayoutProps>?` | Replaces the chrome (header, `<main>`, footer). |
| `templates` | see below | Per-template overrides. |
| `blocks` | `{ [blockType]?: BlockComponent }` | Per-block renderer overrides. |
| `appearanceDefaults` | `Record<string, unknown>?` | Recommended Appearance values, applied with the "Apply recommended appearance" button. |
| `options` | `Field[]?` | Payload fields for theme options, stored in JSON keyed by slug (no migration). |

`templates`:

| Key | Props | Used for |
| --- | --- | --- |
| `home` | `HomeTemplateProps` | Blog index: `/`, `/page/<n>`, and the posts page (plus `/page/<n>`) when Reading uses a static homepage. |
| `archive` | `ArchiveTemplateProps` | `/category/<slug>`, `/tag/<slug>`, `/author/<slug>`, `/<yyyy>/<mm>`, each with `/page/<n>`. |
| `search` | `SearchTemplateProps` | `/search?q=` (posts and pages, `&page=<n>`). |
| `single` | `SingleTemplateProps` | One post. |
| `comments` | `CommentsTemplateProps` | The comments section under a post (threaded list + form). Rendered by core into `single`'s `commentsSlot` when the active theme `supports.comments`. |
| `page` | `PageTemplateProps` | Fallback for a page whose template key is unknown. |
| `pageTemplates` | `Record<string, { label, component }>` | Selectable page templates (stored key -> entry). |
| `notFound` | `NotFoundTemplateProps` | 404. |

### Props

- `LayoutProps`: `children` plus `ChromeProps`: `siteTitle`, `tagline`, `logo ({ url, alt } | null)`, `headerMenu`, `footerMenu` (resolved menus, render with `base/SiteNav`), `footerText`, `showAdminLink`, `adminPath`, `showTaglineInHeader`, `language`.
- Every template gets `blocks` (the resolved renderers, pass to `RenderLayout`) and `isDraft`.
- `HomeTemplateProps`: `heading { href, text }`, `posts` (sorted, sticky first), `pagination` (`Pagination | null`), `settings`.
- `ArchiveTemplateProps`: `kind` (`category | tag | author | date`), `label` ("Category", "Tag", "Author", "Month"), `title` (term name: render it as the visible `h1`), `description?` (category description or author bio), `author?` (`{ name, bio, avatar, slug }`, public fields only), `posts`, `pagination`, `settings`. Visibility is already applied: private posts are hidden from anonymous visitors, password posts arrive with `visibility: 'password'` (label them "Protected: ..." and skip the excerpt), trashed posts never appear.
- `SearchTemplateProps`: `query` (empty means show only the form), `results` (`SearchResult[]`: `{ id, type: 'post' | 'page', title, href, excerpt, date, protected }`), `totalResults`, `pagination`, `settings`. Render `<SearchForm query={query} />` from `base/SearchForm`.
- `Pagination`: `{ page, totalPages, prev, next, pages }` where `prev`/`next` are hrefs or null and `pages` is a list of `{ kind: 'page', n, href, current }` and `{ kind: 'gap' }`. Hrefs are canonical (page 1 has no `/page/1`). `base/Pagination` renders `<nav aria-label="Pagination">`; reuse it (it is unstyled, so add `.pagination` CSS) or write your own. `base/PostList` renders the standard `.index-list`.
- `LayoutProps.showSearch`: true when the resolved theme `supports.search`; render `<SearchForm />` in the header when set.
- `SingleTemplateProps`: `post | null` (null for an unsaved draft), `author`, `categories`, `date` (formatted or null), `hero` (`ResolvedImage | null`), `readingTime`, `locked?` (password form action; render the form or delegate to `base`).
- `SingleTemplateProps` also has `commentsSlot?: ReactNode`: the already-rendered `comments` template (null when comments are off for the post, the site, or the theme). Render `{commentsSlot}` after the `<article>`.
- `CommentsTemplateProps`: `threads` (approved top-level comments, each with nested `children`, oldest first; each has `id`, `authorName`, `authorUrl`, `body`, `createdAt`, never an email), `count`, `open` (false when closed by age) with `closedMessage`, `settings { requireNameEmail, threadDepth }`, `postPath`, `postTitle`, `formatDate(iso)`, and `form`: the props for core's `CommentForm` client component (`<CommentForm {...form} />` from `@/frontend/comments/CommentForm`). Reply links use `ReplyLink` from `@/frontend/comments/ReplyLink` with href `${postPath}?replyTo=<id>#respond` (works without JavaScript). Keep the form's `id="respond"`, the honeypot, and the `name`s; they drive the anti-spam checks. Wrap in a `<section id="comments">` and never use `<header>`/`<footer>` inside (Appearance paints them). `base` ships the markup; a child inherits it and only needs CSS (`.comments`, `.comment-list`, `.comment-children`, `.comment`, `.comment-form`, `.comment-field`, `.comment-submit`).
- `PageTemplateProps`: `page | null`, `hero`.
- `BlockProps`: `block`, `dropCap`, `index`, `path` (inline-editor path, e.g. `layout.2`).
- Images: `mediaImage(media, 'thumbnail' | 'medium' | 'large' | 'og')` from `@/utilities/mediaSize` returns `{ url, alt, width, height }` and falls back to the original file when the size was not generated.

## Parent and child fallback

`resolveTheme` walks child, parent, ..., `base` independently for the layout, each template, each block and the page templates. A child lists only what it changes. Page templates are the union across the chain (child wins on key clashes); an unknown key renders `default`. An unknown active slug renders `base`.

## Block overrides

```tsx
const PullQuote: BlockComponent<'pullQuote'> = ({ block, path }) => (
  <blockquote>
    <p {...payloadEditable(`${path}.quote`)}>{block.quote}</p>
  </blockquote>
)
export default defineTheme({ ..., blocks: { pullQuote: PullQuote } })
```

Keep the `payloadEditable(path)` attributes: they drive the inline visual editor. Core wraps each block in the editor row markers (`RenderLayout`), so an override cannot break it.

## Page templates

Add entries under `templates.pageTemplates`, e.g. `wide: { label: 'Wide (magazine feature)', component: WidePage }`. The Pages `template` select lists the union across installed themes; a page using a template the active theme lacks renders `default`. Put `data-template="<key>"` on the root for CSS hooks. Base ships `default`, `full-width` and `landing`.

## CSS rules

1. Create `styles.css` in the theme folder. `npm run themes:sync` bundles every theme's CSS, so **every rule must be scoped** under `html[data-site-theme="<slug>"]`. Prefer `:where(html[data-site-theme="<slug>"]) .x` (zero added specificity), as twentyfive and magazine do.
2. **Never paint `.site-header` or `.site-footer`**: no background, border, border-radius, box-shadow, backdrop-filter. Appearance paints them from `data-navbar-style` / `data-footer-style` (including `!important` rules for dark and full-colour footers). Style `.site-header-inner` / `.site-footer-inner` (padding, flex, max-width) instead. Appearance also paints any bare `header` or `footer` element, so use a `div` for in-article headings blocks.
3. **Colours and fonts come from variables**, never hardcoded: `--background`, `--foreground`, `--primary`, `--primary-foreground`, `--muted`, `--muted-foreground`, `--card`, `--border`, `--ring`, `--radius`, `--typography-fontFamily`, `--typography-headingFamily`, `--typography-baseFontSize`, `--typography-lineHeight`, `--typography-headingWeight`, `--typography-letterSpacing-*`, `--theme-font-scale`. Fallback values in `var(--x, fallback)` are fine. Derive tints with `color-mix(in srgb, var(--foreground) 16%, transparent)`.
4. Keep `body` a column flex with `min-height: 100vh` and `main { flex: 1 0 auto }` so the footer sits at the bottom of short pages.
5. Do not duplicate the light-mode-on-dark-preset fix; core layout handles it.

## Accessibility

Exactly one `h1` per page. On the posts list keep a visually hidden `h1.index-title` whose text is the site title (e2e checks it). Archives and search use a visible `h1.archive-title` with the term name (do not give it the `index-title` class, which themes hide). Keep visible focus styles, provide a skip link when you replace the Layout, and keep link text meaningful.

## appearanceDefaults and options

`appearanceDefaults` mirrors the Appearance document and is applied when an admin clicks "Apply recommended appearance" on the theme card. Only keys that are unset or still at the plugin default are written, so editor choices are never overwritten:

```ts
appearanceDefaults: {
  themeConfiguration: {
    typography: { bodyFont: 'Inter', headingFont: 'Playfair Display', headingWeight: '700', letterSpacing: 'tight' },
    componentStyles: { navbarStyle: 'minimal', footerStyle: 'standard' },
  },
}
```

`navbarStyle`: solid, transparent, blur, floating, minimal. `footerStyle`: standard, minimal, dark, gradient-top, full-color. Font names come from the plugin's font catalogue.

`options` is a `Field[]` array; values are stored in the `themes` global's JSON field keyed by your slug.

## Registry

After adding, renaming or removing a theme folder run:

```bash
npm run themes:sync
```

It rewrites `registry.manifests.generated.ts`, `registry.generated.ts` and `registry.styles.generated.ts` (also runs in `predev` and `prebuild`). Commit them; never hand-edit. If a new slug appears in the `activeTheme` select, run `npm run generate:types` so `payload-types.ts` stays in sync.

## Previewing and activating

Open Appearance > Themes in the admin. Preview opens the site in draft mode with `?theme=<slug>` (only honoured in draft mode, via the `theme-preview` cookie), without changing the live theme. Activate saves `themes.activeTheme`. Activating does not change Appearance; use "Apply recommended appearance" for that.

## Site settings live preview

Admin > Site settings shows unsaved edits in its preview within about a second. The admin posts `{type: 'payload-live-preview', data, globalSlug: 'site-settings'}` to the iframe on every change; `src/frontend/SiteSettingsLivePreview.tsx` (mounted in draft mode only) debounces it, POSTs it to `/next/preview-state` (administrator, draft cookie, allowed Origin, 64 KB cap) and calls `router.refresh()`. `src/utilities/siteSettingsPreview.ts` whitelists and coerces the keys, keeps them in memory per user (5 minute TTL, cleared by the site-settings afterChange hook) and `loadChrome` merges them over the saved settings for draft-mode requests of that same signed-in user only. Nothing is written to the database; the public site never sees them. The store is in memory, which suits the single-node SQLite deployment; a multi-node setup needs a shared store. Moderation keyword fields are not part of the whitelist.

## Testing checklist

1. `npm run themes:sync && npx tsc --noEmit -p tsconfig.json && npm run lint && npm run test:int`.
2. With the dev server running and your theme active (or previewed), curl `/`, a post, `/category/<slug>`, `/tag/<slug>`, `/author/<slug>`, `/<yyyy>/<mm>`, `/search?q=x`, a page (all 200) and a missing path (404). `/?category=<slug>` and `/?tag=<slug>` answer 308 to the archive URL.
3. Screenshots at 1280px and 390px: `npx tsx scripts/screenshots.ts /tmp/shots-mytheme`. Check no horizontal scroll, header/footer full width, one h1, footer at the viewport bottom on a short page.
4. Regression: switch back to `twentyfive`, shoot to another folder and run `npx tsx scripts/compare-screenshots.ts <before> <after>`; it must report no differences.
5. Save an 800x600 `public/themes/<slug>/screenshot.png`.
6. Open a post in the admin inline visual editor and confirm title, hero and blocks are clickable.

## Create a child theme in 5 minutes

1. `mkdir src/themes/mine public/themes/mine`
2. `src/themes/mine/theme.ts`:
   ```ts
   ```ts
   // manifest.ts
   import { defineThemeManifest } from '../contract'
   export default defineThemeManifest({
     description: 'Twenty Twenty-Five with my tweaks.',
     name: 'Mine',
     parent: 'twentyfive',
     screenshot: '/themes/mine/screenshot.png',
     slug: 'mine',
     supports: { comments: false, menus: ['header', 'footer'], sidebar: false },
     version: '1.0.0',
   })
   ```
   `src/themes/mine/theme.ts`:
   ```ts
   import { defineTheme } from '../contract'
   import manifest from './manifest'
   export default defineTheme(manifest, { templates: {} })
   ```
3. `src/themes/mine/styles.css`:
   ```css
   :where(html[data-site-theme="mine"]) .article h1 { letter-spacing: -0.04em; }
   ```
4. `npm run themes:sync` (and `npm run generate:types`).
5. Appearance > Themes > Preview Mine, then Activate.

To change markup, override one template (copy the matching file from `base/templates/`) and list it under `templates`; everything else keeps falling back. See `src/themes/magazine/` for a complete example.

## Forms (form builder)

`@payloadcms/plugin-form-builder` (pinned 3.94.2) provides the Forms and Submissions collections (admin group "Forms"). The `formBlock` body block renders through `FormBlockServer` in `src/frontend/forms/`; base ships the renderer, so every theme inherits it and only needs CSS: `.form-block`, `.form-block-intro`, `.form-block-form`, `.form-block-field`, `.form-block-required`, `.form-block-field-error`, `.form-block-error`, `.form-block-submit`, `.form-block-success`. Keep the hidden `__formId`/`__token` inputs and the `website_url_confirm` honeypot if you ever replace the markup. The server action validates against the form's own field definitions, then applies the honeypot, signed time token (`src/frontend/antispam.ts`, shared with comments) and a DB-backed rate limit (5 per 10 minutes per IP hash). Submissions have no public create access. Upgrade risk: the plugin's field/collection shapes (`forms_blocks_*` tables) change with plugin versions; always pin it to the Payload version and generate a migration.

Email: no email adapter is configured, so Payload logs "No email adapter provided" and the plugin's notification emails are only written to the console. Configure an adapter (`email` in `payload.config.ts`) to actually send them.

## Archive, search and pagination routes (core)

Core owns routing; themes only render. All lists use `queryPosts` in `src/frontend/data/posts.ts` (published only, trashed excluded, private hidden from anonymous visitors, password posts listed, `limit` = Reading "posts per page").

| URL | Notes |
| --- | --- |
| `/page/<n>` | Blog index page n (404 with a static homepage; the posts page uses `<path>/page/<n>`). Sticky posts come first, filling the start of page 1. |
| `/category/<slug>` | Includes posts of child categories (like WordPress). Unknown slug: 404. |
| `/tag/<slug>` | Unknown slug: 404. |
| `/author/<slug>` | Uses the user `slug`; public fields only. An author with no visible posts is 404 (like WordPress). |
| `/<yyyy>/<mm>` | Date archive by `publishedAt`, UTC months. A month with no posts is 404. Month must be two digits. |
| `/search?q=` | Posts and pages, title/excerpt (pages: SEO description), every term must match, case-insensitive. Body text is not searched. `noindex`. |

Each (except search) accepts `/page/<n>`; search uses `&page=<n>`. `/page/1` and `&page=1` redirect (308) to the canonical URL; an out-of-range page is 404; pages above 1 are `noindex`. `/?category=<slug>` and `/?tag=<slug>` redirect (308) to the archive URLs. Taxonomy menu items link to `/category/<slug>` and `/tag/<slug>`.

Precedence with pages (the `[...slug]` catch-all serves nested pages): the static prefixes `category`, `tag`, `author`, `search`, `page`, `posts` are reserved page slugs at the top level. For `/<yyyy>/<mm>` a published page at exactly that path wins over the date archive; otherwise a valid year/month is the archive, and anything else (e.g. `/about/team`) goes to the page catch-all. `<posts page>/page/<n>` only applies when no real page lives at that full path.

## Embed, Custom HTML and synced pattern blocks

- **Embed (`embed`)**: URL, caption, aspect (16:9, 4:3, 1:1, auto). `src/utilities/embed.ts` allowlists YouTube, Vimeo, Spotify, SoundCloud and CodePen and asks their public oEmbed endpoints (no keys; cached for a day with `unstable_cache`, see `src/frontend/embed.ts`). Provider HTML is never injected: only the `src` of exactly one `<iframe>` is extracted, checked against the provider's iframe host and path (YouTube is rewritten to `youtube-nocookie.com`), and the renderer rebuilds a lazy, titled, `sandbox`ed iframe itself. Any other URL, X/Twitter (its oEmbed is a script, not an iframe) or a failed lookup renders a plain link card (`.embed-card`). Themes style `.block-embed`, `.embed-frame`, `.embed-card`.
- **Custom HTML (`html`)**: the code is output unfiltered, scripts included, like WordPress' Custom HTML under `unfiltered_html`. **Risk:** anything in it runs on every visitor's page. It is gated by field-level access: only administrators can create or change `code`; editors see it read-only, and an editor's attempt to set or change it is discarded. Editors can still delete the block or reorder it. Treat administrator accounts accordingly and never paste code you do not trust. Presets (Posts > presets) reuse the same block definition, so the same field access applies.
- **Synced patterns (`reusable-blocks`, admin Posts > Synced patterns)**: a title and a body made of every block except `reusableBlock`, so patterns cannot nest. Administrators and editors manage them; any logged-in user can insert one with the Synced pattern block. The block renders the referenced pattern through `RenderLayout` with the active theme's renderers (`BlockProps.blocks` / `depth`). Anonymous visitors only get published patterns; draft mode shows the latest draft. A deleted or unpublished pattern renders nothing (a short hint in draft mode). Depth is capped at 2 (`MAX_REUSABLE_DEPTH`) as a second guard. Inline-editor click targets are not emitted inside a pattern (their paths would point at the host document). Themes style `.reusable-block`, `.reusable-missing`.

## Responsive menu

The header navigation and search collapse behind a menu toggle below a per-theme breakpoint. The structure is shared (`src/themes/base/HeaderMenu.tsx`, a client component); a theme only supplies CSS.

Markup (rendered by the `Layout` of base, ooo and magazine; twentyfive reuses base):

```html
<header class="site-header"><div class="site-header-inner">
  <div class="site-brand">...</div>
  <div class="site-menu" data-toggle-style="icon">            <!-- display: contents -->
    <button class="site-menu-toggle" type="button" aria-expanded="false" aria-controls="ID">
      <span class="site-menu-toggle-icon"><span></span><span></span><span></span></span>
      <span class="site-menu-toggle-label">Menu</span>        <!-- always in the DOM; hidden visually unless data-toggle-style says otherwise -->
    </button>
    <div class="site-menu-panel" id="ID"><nav class="site-nav">...</nav><form class="search-form">...</form></div>  <!-- display: contents -->
  </div>
</div></header>
```

- Above the breakpoint `.site-menu` and `.site-menu-panel` are `display: contents` and the toggle is `display: none`, so the nav and search stay direct flex children of `.site-header-inner` (the desktop layout is whatever the theme already had).
- Below the breakpoint the toggle shows (44px target by default) and `.site-menu-panel` is `display: none` until `.site-menu-toggle[aria-expanded='true']`. The panel stacks the links, turns each `.nav-dropdown` (`<details>`) into an expandable, indented section, and makes the search form fit the width.
- Behaviour (JS): Escape closes and returns focus to the toggle (an open dropdown handles its own Escape first), outside click, clicking a link, navigation and resizing above the breakpoint all close it. The server and first client render are always "closed", so there is no layout shift or hydration mismatch. Without JS, `@media (max-width: BP) and (scripting: none)` hides the toggle and shows the panel stacked.
- The panel is a child element, so it may have a background (default `var(--background)` and `var(--foreground)`, which keeps it readable over ooo's transparent header). Never paint `.site-header` itself.
- Footer menus use the same stacking rules at the breakpoint (columns stack, links get a 44px target).
- `<HeaderMenu toggleStyle="icon" | "icon-label" | "label" label="Menu">` picks the toggle look (default `icon`: hamburger lines with a screen-reader label; ooo passes `icon-label`). Layouts only render it when there are menu items or search.

### Breakpoint

CSS custom properties cannot be used in media queries, so the breakpoint is a literal in each theme's stylesheet. The block at the end of each `styles.css` (`/* ===== Responsive menu ... */`) contains the structure rules inside `@media (max-width: <BP>)` plus the `(scripting: none)` fallback. Current values: base 720px, twentyfive 720px, ooo 781px, magazine 640px. To change a theme's breakpoint edit the two `@media` queries in that block. A new theme copies the block from `src/themes/base/styles.css`, replaces the slug in the selectors and sets its own breakpoint.

### Custom properties

Set them in the theme's own scope (inside the responsive `@media` block, on `html[data-site-theme='<slug>']`). They apply to the collapsed (mobile) menu only; the desktop nav keeps using the theme's own rules.

| Property | Default | Controls |
| --- | --- | --- |
| `--nav-gap` | `0.125rem` | Gap between stacked links |
| `--nav-link-padding` | `0.5rem 0.25rem` | Padding of links and dropdown summaries (min height 44px) |
| `--nav-link-font-size` | `1rem` | Link size |
| `--nav-link-font-weight` | `inherit` | Link weight |
| `--nav-link-letter-spacing` | `normal` | Link tracking |
| `--nav-link-transform` | `none` | Link case (for example `uppercase`) |
| `--nav-link-color` | `inherit` | Link colour |
| `--nav-active-color` | link colour | Colour of `a[aria-current='page']` and the indicator |
| `--nav-active-indicator-width` | `0px` | Width of a left bar on the current link |
| `--nav-panel-bg` | `var(--background, #fff)` | Panel background |
| `--nav-panel-color` | `var(--foreground, #1c1c1c)` | Panel text colour |
| `--nav-panel-border` | `0` | Panel border (shorthand) |
| `--nav-panel-shadow` | `none` | Panel box-shadow |
| `--nav-panel-radius` | `0` | Panel radius |
| `--nav-panel-padding` | `0.25rem 0 0.75rem` | Panel padding |
| `--nav-panel-gap` | `0.5rem` | Gap between nav, button and search |
| `--nav-panel-max-height` | `calc(100vh - 6rem)` | Panel scrolls past this height |
| `--nav-toggle-size` | `44px` | Toggle min width and height |
| `--nav-toggle-radius` | `var(--radius, 4px)` | Toggle radius |
| `--nav-toggle-color` | `inherit` | Toggle colour (inherits the header colour) |
| `--nav-toggle-bg` | `transparent` | Toggle background |
| `--nav-toggle-border` | `1px solid` 28% of the text colour | Toggle border (shorthand) |
| `--nav-toggle-font-weight`, `-letter-spacing`, `-transform` | `600`, `normal`, `none` | Visible "Menu" label (`icon-label` / `label`) |
| `--nav-dropdown-indent` | `1rem` | Indent of dropdown links |
| `--nav-dropdown-bg` | `transparent` | Background of an expanded dropdown list |
| `--nav-dropdown-min-width` | `0` | Min width of an expanded dropdown list |

For anything else use the stable class names (`.site-menu-panel`, `.site-menu-toggle`, `.site-menu-toggle-icon`, `.site-menu-toggle-label`, `.nav-dropdown`, `.nav-button`) in the theme's block. The nested list inside the panel resets `background`, `box-shadow` and `backdrop-filter` with `!important` to beat the Appearance rules for the desktop dropdown.

### Overriding per theme

ooo sets uppercase, tracking and a hairline-bordered toggle with a visible "Menu" label and adds a rule so links stay readable on its transparent-over-hero header. Magazine keeps its small tracked uppercase nav with a square toggle. Twentyfive uses the defaults with its own sizes. Check every navbar style (solid, transparent, blur, floating, minimal) at 320, 375 and 768px: no horizontal scroll, panel opens and closes with the toggle, Escape and outside click.

## Customize settings contract

Admin > Customize (the `appearance-settings` global) writes `data-*` attributes on `<html>` and CSS variables, and injects `!important` rules for a few of them. A theme must *consume* them or the setting does nothing on the public site. `base` and `ooo` are the reference implementations (search their `styles.css` for "Customize settings contract").

### Markup hooks

Appearance's generated CSS targets these hooks, so put them on your markup:

| Hook | Put it on | Appearance does |
| --- | --- | --- |
| `data-card` | every card-like surface (post rows/cards, callouts, embed cards) | effect style (glass, neumorphic, clay, elevated, flat), `bordered`, `gradient-border`, hover lift/scale/glow/tilt, border style/width |
| `data-btn` | every button-like element you own (`<a>`/`<button>`) | variant (outlined, ghost, gradient, pill, brutal) and size (padding, font size) |
| `data-img` (or `.themed-image`) | content images (heroes, block images, card photos), not logos or avatars | image style: rounded, circle, grayscale (hover colour), duotone, polaroid |
| `data-link` (or `.themed-link`) | standalone text links | link style (underline, underline-hover, none, highlight, animated) |

Elements core renders (`.comment-submit`, `.form-block-submit`, rich text links) cannot carry the attributes, so list their classes in your own selector (`:is([data-btn], .comment-submit, .form-block-submit)`, `:is([data-link], .article-body a, ...)`).

### Attributes and variables to honour

| Setting (Customize tab) | Attribute / variable | Theme obligation |
| --- | --- | --- |
| Primary button style | `data-button-variant` = filled, outlined, ghost, gradient, pill, brutal | Define the filled look on your buttons; Appearance overrides the rest only on `[data-btn]`, so repeat them for class-only buttons. |
| Button size | `data-button-size` = small, medium, large, xl | Set padding and font size from the size (Appearance does it on `[data-btn]`). |
| Card style | `data-card-style` = elevated, flat, bordered, glass, neumorphic, gradient-border (`--card-style`, `--card-bg-opacity`, `--card-padding`) | Give `[data-card]` its base chrome and implement elevated, flat, glass, neumorphic (Appearance only does bordered and gradient-border). Note Appearance's "flat" effect forces `box-shadow: none !important` and `backdrop-filter: none !important`, so an explicit card style must out-rank it while the effect is flat (see `base`). |
| Card hover effect | `data-card-hover` = none, lift, scale, shadow, glow, tilt | Appearance does all but `shadow`; add a `transition`. |
| Navbar style | `data-navbar-style` = solid, transparent, blur, floating, minimal | Appearance paints `header`. Never paint it yourself. Make `blur` and `floating` headers `position: sticky` so the effect is visible; `transparent` may overlay a hero. |
| Footer style | `data-footer-style` = standard, minimal, dark, gradient-top, full-color | Appearance paints `footer` (with `!important`); use `currentColor` for footer text. |
| Image style | `data-image-style` = default, rounded, circle, vignette, grayscale, duotone, polaroid | Tag images with `data-img`. An inset `box-shadow` (Appearance's vignette) is invisible on an `<img>`, so mask or overlay it; duotone needs a host with a background. |
| Link style | `data-link-style` = underline, underline-hover, none, highlight, animated | Style content links per value. |
| Scroll reveal | `data-scroll-reveal="off"` (only present when disabled) | Reveal on scroll with CSS scroll-driven animations (`animation-timeline: view()`, opacity and `translate` only) inside `@supports` and `prefers-reduced-motion: no-preference`; skip when off or `data-animation-level="none"`. No JS, no layout shift, visible without support. |
| Hover micro-animations | `data-hover-animations="off"` (only present when disabled) | Use the individual `translate`/`scale` properties for hover motion (Appearance already cancels `transform` on `[data-card]`/`[data-btn]`) and set `transition-duration: 0s` when off. |
| Animation level | `data-animation-level`, `--animation-duration`, `--animation-easing`, `--animation-scale` | Drive every transition from `--animation-duration`/`--animation-easing`; scale motion distance by `--animation-scale` (0 for none). |
| Effect style | `data-effect-style` = flat, elevated, glass, neumorphic, clay | Handled on `[data-card]` by Appearance (and `header` for glass). |
| Shadow intensity | `data-shadow-intensity`, `--card-shadow` | Use `var(--card-shadow)` on cards and floating surfaces (dropdowns). |
| Backdrop blur | `data-backdrop-blur`, `--backdrop-blur`, `--card-bg-opacity` | Use `blur(var(--backdrop-blur))` on glass cards and translucent popovers. |
| Border style / width | `data-border-style`, `data-border-width`, `--border-style`, `--border-width` | Cards follow the variables (Appearance handles `[data-card]` when not solid/1px). Inputs and dividers should use them too, treating `none`/`0px` as solid/1px so forms stay usable. |
| Border radius | `data-border-radius`, `--radius-xs` ... `--radius-xl`, `--radius` | Take every radius from these variables, never a literal. |
| Spacing | `data-spacing` = compact, medium, spacious (`comfortable` is stored as `spacious`) | Appearance's `--card-padding` etc. are only a multiplier; multiply your section, card and block spacing by your own `--sp` set per attribute (base: 0.75 / 1 / 1.5; ooo re-bases so its designed rhythm equals `spacious`). |
| Font scale | `data-font-scale`, `--theme-font-scale` | Multiply the base font size (`calc(var(--typography-baseFontSize) * var(--theme-font-scale))`). There is no admin control for it today. |
| Typography | `--typography-fontFamily`, `-headingFamily`, `-baseFontSize`, `-lineHeight`, `-headingWeight`, `-headingLetterSpacing`, `-headingTransform` | Read these with fallbacks. Heading tracking set to anything but wider sets `headingTransform: none`, so a theme whose design is uppercase (ooo) keeps its own transform. |
| Advanced: Custom CSS, colour mode | injected by Appearance | Nothing to do. |

`appearanceDefaults` should list only values your design needs; a stale default that the theme now honours can change the look (ooo uses `letterSpacing: 'preset'` for that reason).

### Checking a theme

Run `buildLivePreviewThemeRuntime(config)` from `@kilivi/payloadcms-theme-management/utils/livePreviewThemeRuntime` to get exactly the attributes and CSS the live preview applies, set them on a static render of your templates, and probe `getComputedStyle` for each value above.

## Post navigation

WordPress-style "Previous post" / "Next post" links under a single post. Previous is the next-older published post, next the next-newer.

- Data (core): `loadAdjacentPosts({ payload, post, canSeePrivate })` in `src/frontend/data/posts.ts`. Two indexed queries (`limit: 1`, `depth: 0`, `select` of title, slug, publishedAt, visibility), ordered by `publishedAt` then `id`. Same visibility rules as lists: published only, trashed and future-dated posts excluded, private posts only for a logged-in user, password posts titled "Protected: <title>". The post route skips it in draft mode and for locked posts; a post without `publishedAt` has no neighbours.
- Contract: `SingleTemplateProps.adjacent?: { previous: PostLink | null; next: PostLink | null }` with `PostLink = { href, title }` (title is already display-safe).
- Component: `<PostNavigation adjacent={adjacent} />` from `src/themes/base/PostNavigation.tsx`. Base, ooo and magazine Single render it between the `<article>` and `{commentsSlot}`; twentyfive inherits base. A theme with its own `Single` must render it too. It renders nothing when both are null and omits an empty slot.
- Markup: `<nav class="post-navigation" aria-label="Post navigation">` holding `<a class="post-navigation-link post-navigation-prev" rel="prev" data-link>` and `...-next` (`rel="next"`), each with `.post-navigation-label` ("Previous post" / "Next post") and `.post-navigation-title`. Titles are clamped to two lines by CSS, never in the markup.
- CSS: each theme's `styles.css` ends with a "Post navigation" block scoped by `html[data-site-theme='<slug>']`: two grid columns (prev left aligned, next right aligned, a lone link keeps its column), stacked and left aligned at the theme's menu breakpoint (base 720px, twentyfive 720px, ooo 781px, magazine 640px), 44px minimum target, `--radius*` and `--sp` honoured, no header/footer paint properties.

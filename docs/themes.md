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
  registry.generated.ts       GENERATED: slug -> manifest
  registry.styles.generated.ts GENERATED: imports every styles.css
  base/                       minimal parent of every theme
  twentyfive/                 645px reading column, only adds styles.css
  magazine/                   editorial demo theme (layout, home, single, block, page template)
    theme.tsx                 manifest (default export of defineTheme)
    Layout.tsx  blocks.tsx  templates/*.tsx  styles.css
public/themes/<slug>/screenshot.png   800x600 card image
```

The folder name is the slug. The manifest is `theme.ts` or `theme.tsx`.

## Contract reference

`defineTheme({...})` takes a `ThemeDefinition` (`src/themes/contract.ts`):

| Field | Type | Notes |
| --- | --- | --- |
| `slug` | `string` | Must equal the folder name. |
| `name`, `description`, `version` | `string` | Shown in Appearance > Themes. |
| `parent` | `string?` | Parent slug. Anything you omit falls back to it, then to `base`. |
| `screenshot` | `string` | Public path, `/themes/<slug>/screenshot.png`. |
| `supports` | `{ comments: boolean; sidebar: boolean; menus: ('header' \| 'footer')[] }` | Declares capabilities. |
| `Layout` | `ComponentType<LayoutProps>?` | Replaces the chrome (header, `<main>`, footer). |
| `templates` | see below | Per-template overrides. |
| `blocks` | `{ [blockType]?: BlockComponent }` | Per-block renderer overrides. |
| `appearanceDefaults` | `Record<string, unknown>?` | Recommended Appearance values, applied with the "Apply recommended appearance" button. |
| `options` | `Field[]?` | Payload fields for theme options, stored in JSON keyed by slug (no migration). |

`templates`:

| Key | Props | Used for |
| --- | --- | --- |
| `home` | `HomeTemplateProps` | Posts list (also `?category=` and `?tag=`). |
| `archive` | `ArchiveTemplateProps` | Same data as home plus `description`; taxonomy archives. |
| `search` | `SearchTemplateProps` | Search results. |
| `single` | `SingleTemplateProps` | One post. |
| `comments` | `CommentsTemplateProps` | The comments section under a post (threaded list + form). Rendered by core into `single`'s `commentsSlot` when the active theme `supports.comments`. |
| `page` | `PageTemplateProps` | Fallback for a page whose template key is unknown. |
| `pageTemplates` | `Record<string, { label, component }>` | Selectable page templates (stored key -> entry). |
| `notFound` | `NotFoundTemplateProps` | 404. |

### Props

- `LayoutProps`: `children` plus `ChromeProps`: `siteTitle`, `tagline`, `logo ({ url, alt } | null)`, `headerMenu`, `footerMenu` (resolved menus, render with `base/SiteNav`), `footerText`, `showAdminLink`, `adminPath`, `showTaglineInHeader`, `language`.
- Every template gets `blocks` (the resolved renderers, pass to `RenderLayout`) and `isDraft`.
- `HomeTemplateProps`: `heading { href, text }`, `posts` (sorted, sticky first), `settings`.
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

Exactly one `h1` per page. On the posts list keep a visually hidden `h1.index-title` whose text is the site title (e2e checks it). Keep visible focus styles, provide a skip link when you replace the Layout, and keep link text meaningful.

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

It rewrites `registry.generated.ts` and `registry.styles.generated.ts` (also runs in `predev` and `prebuild`). Commit them; never hand-edit. If a new slug appears in the `activeTheme` select, run `npm run generate:types` so `payload-types.ts` stays in sync.

## Previewing and activating

Open Appearance > Themes in the admin. Preview opens the site in draft mode with `?theme=<slug>` (only honoured in draft mode, via the `theme-preview` cookie), without changing the live theme. Activate saves `themes.activeTheme`. Activating does not change Appearance; use "Apply recommended appearance" for that.

## Testing checklist

1. `npm run themes:sync && npx tsc --noEmit -p tsconfig.json && npm run lint && npm run test:int`.
2. With the dev server running and your theme active (or previewed), curl `/`, a post, `/?category=<slug>`, a page, search (all 200) and a missing path (404).
3. Screenshots at 1280px and 390px: `npx tsx scripts/screenshots.ts /tmp/shots-mytheme`. Check no horizontal scroll, header/footer full width, one h1, footer at the viewport bottom on a short page.
4. Regression: switch back to `twentyfive`, shoot to another folder and run `npx tsx scripts/compare-screenshots.ts <before> <after>`; it must report no differences.
5. Save an 800x600 `public/themes/<slug>/screenshot.png`.
6. Open a post in the admin inline visual editor and confirm title, hero and blocks are clickable.

## Create a child theme in 5 minutes

1. `mkdir src/themes/mine public/themes/mine`
2. `src/themes/mine/theme.ts`:
   ```ts
   import { defineTheme } from '../contract'
   export default defineTheme({
     description: 'Twenty Twenty-Five with my tweaks.',
     name: 'Mine',
     parent: 'twentyfive',
     screenshot: '/themes/mine/screenshot.png',
     slug: 'mine',
     supports: { comments: false, menus: ['header', 'footer'], sidebar: false },
     templates: {},
     version: '1.0.0',
   })
   ```
3. `src/themes/mine/styles.css`:
   ```css
   :where(html[data-site-theme="mine"]) .article h1 { letter-spacing: -0.04em; }
   ```
4. `npm run themes:sync` (and `npm run generate:types`).
5. Appearance > Themes > Preview Mine, then Activate.

To change markup, override one template (copy the matching file from `base/templates/`) and list it under `templates`; everything else keeps falling back. See `src/themes/magazine/` for a complete example.

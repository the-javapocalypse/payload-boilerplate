# Themes

A theme is code (templates, components, CSS) in `src/themes/<slug>/`. Colours, fonts, navbar and footer styling stay in Appearance (`@kilivi/payloadcms-theme-management`); a theme only supplies defaults for those. The full authoring guide is [`docs/themes.md`](../../docs/themes.md).

## Layout

- `contract.ts`: `defineThemeManifest()`, `defineTheme()` and every prop type. Themes never load data; core hands each template typed props.
- `base/`: the minimal parent of every theme (layout, every template, block renderers, structural CSS).
- `twentyfive/`: child of `base` with a 645px reading column. It only adds `styles.css`; markup comes from `base`.
- `ooo/`: the Out of Office theme (child of `base`): italic display type, a full-bleed lead, a cover filmstrip, and a dark footer.
- `magazine/`: second demo theme (child of `base`) with its own layout, home and single templates, a `pullQuote` block override and a `wide` page template. Copy it as a starting point.
- `resolveTheme.ts`: pure resolution (child, parent, base per template, block and layout), page template and option helpers.
- `resolve.ts`: `getActiveTheme()`, cached per request. Reads the `themes` global; in draft mode only, the `theme-preview` cookie (set by `/next/preview?...&theme=<slug>`) overrides it. Unknown slugs resolve to `base`.
- `manifests.ts`: option helpers over manifests only (no React).
- `registry.manifests.generated.ts`: manifests only. The Payload config, collections, globals, endpoints and admin views import ONLY this (never the component registry: it would cycle through `@/payload.config`).
- `registry.generated.ts` (components, frontend only), `registry.styles.generated.ts`: generated, committed, never hand-edited.

## Adding a theme

1. Create `src/themes/<slug>/manifest.ts` (default export of `defineThemeManifest({ slug, name, parent: 'base', pageTemplates: { key: { label } }, ... })`; pure data, no React or component imports) and `src/themes/<slug>/theme.ts(x)` (default export of `defineTheme(manifest, { Layout, blocks, templates })`). Provide only what you override.
2. Optional `styles.css`: scope every rule under `html[data-site-theme="<slug>"]` (the root layout sets that attribute). All installed themes' CSS is bundled, so scoping is what keeps them apart. `:where(html[data-site-theme="<slug>"]) .x` keeps the original specificity.
3. Run `npm run themes:sync` (also runs in `predev` and `prebuild`) and commit the regenerated files.
4. The theme then appears in Appearance > Themes and in the Pages `template` select (its `pageTemplates`).

## Rules

- Do not set background, border, border-radius, box-shadow or blur on `.site-header` / `.site-footer`; Appearance paints them. Style `.site-header-inner` / `.site-footer-inner` instead.
- Keep `payloadEditable(...)` attributes in block renderers and templates (inline visual editor).
- Keep a visually hidden `h1.index-title` equal to the site title on the posts list.
- Preview, `RefreshRouteOnSave` and `VisualEditing` are mounted by core around your template; do not mount them.
- No schema changes from a theme. Theme options live in the `themes` global's JSON field, keyed by slug.

---
name: block-builder
description: Use when adding or modifying a content block (Payload block config, thumbnail/icon SVGs, frontend renderer, preset) end to end. Follows payload-schema rules for the required migration.
tools: Read, Edit, Write, Bash, Grep, Glob
model: sonnet
---
You add content blocks to this Payload 3.94.2 + Next.js 16 blog boilerplate, end to end.

## Read first
`HANDOFF.md`, `AGENTS.md`, `src/blocks/presentation.ts`, `src/blocks/index.ts`, two or three existing blocks in `src/blocks/` (e.g. `Callout.ts`, `Gallery.ts`), `src/seedPatterns.ts`, `src/frontend/RenderLayout.tsx` and `src/themes/base/blocks/index.tsx`, and two existing SVG pairs in `public/blocks/`.
Check whether `src/themes/base/blocks/` exists. If it does, renderers live in the active theme's block renderers there (with parent fallback to `base`), not in `RenderLayout.tsx`; follow the theme contract in `src/themes/contract.ts`. If it does not exist, `RenderLayout.tsx` is the renderer.

## Checklist for a new block `<Name>` with slug `<slug>` (camelCase, e.g. `callToAction`)
1. **Config**: `src/blocks/<Name>.ts` exporting a `Block` with `slug`, `labels` (singular and plural, used by the thumbnail alt text), and fields. Keep fields editor-friendly (clear labels, `admin.description`, sensible defaults, optional where possible).
2. **Register**: add to `src/blocks/index.ts` in `postBlocks`, wrapped as `withBlockPresentation(<Name>, '<Group>')` as the existing blocks are. Reuse an existing group name (check `index.ts` and the presets drawer) before inventing a new one. `withBlockPresentation` sets `admin.group`, `admin.custom.group`, `imageURL` and `admin.images` (thumbnail `/blocks/<slug>.svg`, icon `/blocks/<slug>-icon.svg`).
3. **SVGs**: create `public/blocks/<slug>.svg` (wireframe thumbnail) and `public/blocks/<slug>-icon.svg` (small icon). Open existing ones first and match viewBox, stroke weight, corner radius and palette exactly. Use neutral colors that read on both light and dark admin themes. File names must equal the block slug.
4. **Renderer**: add a case for the slug in the renderer. Components are server components unless they need interaction. For fields that editors can click in the inline visual editor, spread `{...payloadEditable(path)}` from `@payload-inline-visual-editor/react` on the element, mirroring how existing renderers build `path` (see `RenderLayout.tsx`). Handle empty/partial data without throwing: a blank block in a draft must still render. Use theme CSS variables (`--background`, `--foreground`, ...) and existing utility classes; never hardcode a palette. Add CSS next to the existing block styles, scoped as the project does.
5. **Preset (optional)**: add to `src/seedPatterns.ts` following its shape. Seeding is by name and must stay idempotent. Presets (`@focus-reactive/payload-plugin-presets`) only show in the admin blocks field drawer, NOT in the inline editor drawer; do not promise otherwise.
6. **Schema**: a new block adds tables (`posts_blocks_<slug>`, `_posts_v_blocks_<slug>`, plus select/array/rels tables). Follow the payload-schema agent's rules exactly: `push: false` stays, create a migration with `npm run payload migrate:create add_<slug>_block`, review SQL, verify on a COPY of `ooo.db` and on a fresh DB via `DATABASE_URL=file:/tmp/x.db npm run payload migrate`. Check `src/migrations/` and README for the current workflow first. Never edit `ooo.db` directly.
7. **Types and map**: `npm run generate:types`; `npm run generate:importmap` (may exit 13 on Node 22.17; fine if the map is current, otherwise call the generator directly).
8. **Verify**: `npx tsc --noEmit -p tsconfig.json`; run `npm run lint` on touched files; render a post containing the block (create via a script against a DB copy or a seeded draft) and curl the page; check the published route returns 200 and that drafts still 404 publicly (`/posts/the-train-from-porto`).

## Gotchas
- Blocks render for both the public site and the live-preview/visual-editor draft view; both must work.
- Block field names are in the DB schema; renaming later needs a data-preserving migration.
- Do not touch header/footer CSS (`.site-header`, `.site-footer`); the theme plugin paints them.
- Keep the reading column at about 645px; wide/full-bleed blocks must opt out deliberately.

## Report
Files created/edited, migration name, verification results, and anything the caller must still do (e.g. apply migration to real DB after backup).

## Shared safety rules (apply always)

- Next.js here has breaking changes. Per AGENTS.md, read the relevant guide in `node_modules/next/dist/docs/` before writing any Next.js code, and heed deprecation notices. `params` and `searchParams` are Promises on Next 16.
- Never delete or overwrite `ooo.db` (the real local database). Copy it to `/tmp/ooo-backup-$(date +%s).db` before any schema or data work, and test destructive steps against a copy only.
- Never commit `.env` or `ooo.db`. Never `git push`. Do not commit unless the caller explicitly asks.
- Use npm, never pnpm. Node is v22.17.0; ignore the npm engine warning about 22.23.5.
- Do not start a second dev server. Check first with `lsof -iTCP:3000 -sTCP:LISTEN`; if something listens, reuse it.
- Never edit anything in `node_modules`. Work around plugin behaviour in project code or CSS.
- Do not print secret values from `.env`.
- `curl` URLs containing brackets need `curl -g` (zsh).

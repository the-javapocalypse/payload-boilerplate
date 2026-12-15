# Tests

Vitest 4 (node environment) for unit and int specs, Playwright for e2e. npm only.

| Kind | Path | Name | Needs |
| --- | --- | --- | --- |
| unit | `tests/unit/` | `*.spec.ts(x)` | nothing (no DB) |
| int | `tests/int/` | `*.int.spec.ts(x)` | MongoDB (throwaway `ooo-int-test` database, dropped in global setup) |
| e2e | `tests/e2e/` | `*.e2e.spec.ts` | running dev server on :3000 (on a throwaway database, with `ANALYTICS_PROVIDER=demo` for the ads tracking test). Do not run casually. |
| helpers | `tests/helpers/` | | shared by the above |

Rules: never point int tests at your dev database (they use the throwaway `ooo-int-test` database on the same cluster as `INT_DATABASE_URL` or `DATABASE_URL`). Every test
cleans what it creates (`setupSeed()` does it for you). Use `.tsx` for specs that contain JSX.

## Running

```bash
npm run test:int                      # whole vitest suite (unit + int)
npm run test:int -- tests/unit/foo.spec.ts
npm run test:coverage                 # suite + coverage + file-coverage gate
npm run coverage:report -- --depth 2 --files   # uncovered lines per directory (reads coverage/)
npm run coverage:files                # only the "95% of files touched" gate
```

Coverage (`vitest.config.mts`): v8, every `src/**/*.{ts,tsx}` counts (untouched files are 0%),
except generated files and Payload's generated `src/app/(payload)/**` shell.
Thresholds: lines/functions/statements 95; branches 0 for now (set it once the area work is done).
Reports: `coverage/` (gitignored): `index.html`, `lcov.info`, `coverage-summary.json`.

### Concurrency: one DB per run (important when several runs happen at once)

The int DB is a Mongo database (`ooo-int-test`) that global setup drops at the start and end, so two
runs sharing it corrupt each other. Give every run its own name:

```bash
INT_DB_NAME=ooo-int-$RANDOM npm run test:int -- tests/int/foo.int.spec.ts
INT_DB_NAME=ooo-int-$RANDOM npm run test:coverage
```

Note `coverage/` is shared too: concurrent `--coverage` runs overwrite each other's report. For a
per-agent report add `--coverage.reportsDirectory=$(mktemp -d)` (and read the summary from there).

## Helpers (`tests/helpers/`)

### `nextMocks.ts`: Next.js module mocks
Import first, before any `src/` import. Mocks `next/headers`, `next/navigation`, `next/cache`,
`next/link`, `next/image`, `server-only`. `redirect`/`permanentRedirect`/`notFound` throw Next's real
sentinel errors.

```ts
import '../helpers/nextMocks'
import { expectNotFound, expectRedirect, nextSpies, resetNextMocks, setCookies, setDraftMode, setHeaders } from '../helpers/nextMocks'
beforeEach(resetNextMocks)

setDraftMode(true); setCookies({ 'payload-token': 'x' }); setHeaders({ 'x-forwarded-for': '1.1.1.1' })
await expectRedirect(() => Page(props), '/new', { permanent: true })
await expectNotFound(Page(props))
expect(nextSpies.revalidateTag).toHaveBeenCalledWith('posts', 'max')
// client hooks: setPathname('/a'), setSearchParams({ q: 'x' }), nextSpies.router.push/refresh/replace
// cookies written by code: cookieWrites()
```

### `render.tsx`: server components in node
```ts
const html = await renderServer(AsyncComponent, props)      // awaits nested async components too
const html2 = await renderPage(Page, { params: { slug: 'a' }, searchParams: { q: 'x' } })
const doc = parseHtml(html); doc.querySelector('h1')        // jsdom Document for assertions
textOf(html)                                                 // visible text
renderHtml(<Sync />)                                         // plain renderToStaticMarkup
pageProps({ params: { slug: 'a' } })                        // { params: Promise, searchParams: Promise }
```
Only calls *async* function components itself; sync components render normally (hooks without state
work, state/effects/events do not: use `client.tsx`).

### `client.tsx`: client components (hooks, effects, clicks) with jsdom
Feasible and proven (`tests/unit/headerMenu.spec.tsx`, `refreshRouteOnSave.spec.tsx`). Opt in per
file with a first-line docblock; the global environment stays node because jsdom's realm breaks
Payload's image resizing. Use for pure UI components only: do not load Payload in a jsdom spec.
Do not import `client.tsx` from node-environment specs.

```tsx
// @vitest-environment jsdom
import '../helpers/nextMocks'
import { fireEvent, renderClient, screen, pointerDown, act } from '../helpers/client'
renderClient(<HeaderMenu>...</HeaderMenu>)
fireEvent.click(screen.getByRole('button', { name: /menu/i }))
```
`@testing-library/react` + `@testing-library/dom` + `jsdom` are pinned devDependencies; cleanup runs
after each test automatically.

### `payload.ts`: Payload harness (int specs)
```ts
const payload = await getTestPayload()
const seed = setupSeed()                       // afterAll cleanup registered for you
const post = await seed.post({ author: (await seed.author()).id })   // published; { status: 'draft' } for draft
const page = await seed.page(); const cat = await seed.category(); const tag = await seed.tag()
const media = await seed.media()             // 1x1 PNG (written to ./media, removed on cleanup)
const admin = await seed.loginAs('administrator')   // use as { user: admin, overrideAccess: false }
seed.track('comments', id)                   // register records you created yourself
```
Slugs and emails are unique per call. Cleanup order handles dependencies.

### `users.ts`: DB-free users
`fakeUser('editor')`, `fakeReq(user | null)` for access functions, `ROLES`.

### `routes.ts`: route handlers
```ts
import { callRoute, makeRequest } from '../helpers/routes'
const res = await callRoute(POST, '/next/preview-state', { method: 'POST', headers: { origin }, json: {...}, cookies: {...}, params: { slug: 'a' } })
expect(res.status).toBe(403)
```
Route handlers that need Next's request scope read `draftMode()`/`cookies()`/`headers()`: control
them with `nextMocks`.

## Conventions
- Import `../helpers/nextMocks` as the first import of any spec whose code path touches `next/*`.
- Prefer unit specs (no DB). Use int only when Payload hooks/queries are the point.
- Unique slugs (`seed.unique('x')`), no reliance on seeded demo data, no order dependence between specs.
- Do not change production code for testability without noting it in the PR.

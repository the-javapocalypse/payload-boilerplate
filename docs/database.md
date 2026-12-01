# Database and migrations

The database is SQLite (`ooo.db`, gitignored). Schema changes go through versioned Payload migrations in `src/migrations/`. `push` is disabled (`push: false`) and must stay disabled.

## Changing the schema

1. Edit the collection, global, or plugin config.
2. `npm run migrate:create <name>` and review the generated file in `src/migrations/`. Edit it if it would drop or rename data.
3. Back up first if the change touches existing data (see below), then `npm run migrate`.
4. `npm run generate:types`.

Check state with `npm run migrate:status`. In production, run `npm run migrate` before `npm run start`. `build` does not touch the database.

Never use drizzle push and never hand-apply schema SQL. Commit the generated `.ts` and `.json` files and `index.ts`.

## Exit code 13 workaround

Payload's `bin.js` can exit 13 ("Detected unsettled top-level await") on Node 22.17, mostly on the first run after files changed. The `migrate*` npm scripts already use the more reliable form (`--import=tsx/esm` plus `--disable-transpile`). If you still see exit 13 with no migration output, re-run the command. Confirm it finished by looking for `Done.` in the output.

`generate:types` and `generate:importmap` use the plain Payload CLI and may need a re-run for the same reason.

## Existing database: mark the baseline once

`src/migrations/*_baseline.ts` creates the whole schema from scratch. A database built before migrations existed already has those tables, so running `up` would fail. Mark it as applied instead:

```bash
cp ooo.db "/tmp/ooo-backup-$(date +%s).db"
npm run db:mark-baseline
npm run migrate:status   # baseline: Ran = Yes
```

`scripts/mark-baseline.ts` is idempotent. It only edits `payload_migrations`: it inserts the baseline row (batch 1) and removes the old `dev` / batch -1 marker left by push, which would otherwise make `migrate` prompt about data loss. It does nothing on an empty database.

A fresh or empty database just runs `npm run migrate`. `onInit` then seeds missing content on first start (the seed is idempotent).

## Backups

```bash
sqlite3 ooo.db ".backup '/tmp/ooo-backup-$(date +%s).db'"
```

or `cp ooo.db <dest>` while the dev server is idle. Use `DATABASE_URL=file:/tmp/copy.db npm run migrate` to rehearse a migration on a copy.

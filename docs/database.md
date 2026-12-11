# Database

The database is MongoDB (`@payloadcms/db-mongodb`, `mongooseAdapter` in `src/payload.config.ts`). The connection string is `DATABASE_URL` in `.env`. It holds credentials, so `.env` is gitignored and must never be committed. Document IDs are ObjectID strings.

## Connection

- Local: `DATABASE_URL=mongodb://127.0.0.1:27017/ooo` (for example `docker compose up mongo`, or a local `mongod`).
- Atlas or any hosted cluster: `DATABASE_URL=mongodb+srv://<user>:<password>@<cluster>/ooo?retryWrites=true&w=majority`. Allow the app's IP in the cluster's network access list.

## Changing the schema

There are no schema migrations. Edit the collection, global or plugin config, then run `npm run generate:types`. Collections and indexes are created on demand (indexes come from `index: true` / `unique: true` on fields).

When a change alters the shape of data that already exists (renaming a field, moving a value, changing a type), write a one-off data script under `scripts/` that reads and updates documents through the Payload local API, run it once, and take a backup first. Keep it idempotent.

## Backups

```bash
scripts/backup-db.sh                 # mongodump of DATABASE_URL into ./backups
mongorestore --uri "$DATABASE_URL" --gzip --archive=backups/<file>.archive.gz --drop
```

See [operations.md](operations.md) for retention and restore. Media in `media/` is backed up separately.

## Tests

Integration tests use a throwaway database, `ooo-int-test` (override with `INT_DB_NAME`), on the same cluster as `INT_DATABASE_URL` or `DATABASE_URL`. Global setup drops it at the start and end of the run. See [tests/README.md](../tests/README.md).

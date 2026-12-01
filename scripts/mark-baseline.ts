/**
 * Marks an EXISTING database (built before versioned migrations, via drizzle
 * push + hand-applied SQL) as already having the baseline migration applied,
 * without running its `up`.
 *
 * Idempotent. Does nothing on an empty database (run `npm run migrate` there).
 * Only touches `payload_migrations`:
 *   - inserts the baseline row if missing
 *   - removes the leftover dev-mode push marker (name "dev", batch -1), which
 *     otherwise makes `payload migrate` prompt about data loss.
 *
 * Usage: npm run db:mark-baseline   (uses DATABASE_URL from .env)
 */
import { createClient } from '@libsql/client'
import { config as loadEnv } from 'dotenv'
import fs from 'node:fs'
import path from 'node:path'

loadEnv()

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set')

const migrationsDir = path.resolve(process.cwd(), 'src/migrations')
const baselineFile = fs.readdirSync(migrationsDir).filter((f) => /_baseline\.ts$/.test(f)).sort()[0]
if (!baselineFile) throw new Error('No *_baseline.ts found in src/migrations')
const baseline = baselineFile.replace(/\.ts$/, '')

const client = createClient({ url })

async function main() {
  const has = async (table: string) =>
    (await client.execute({ sql: "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", args: [table] })).rows
      .length > 0

  if (!(await has('posts'))) {
    console.log('No `posts` table: database is empty. Run `npm run migrate` instead. Nothing changed.')
    return
  }

  await client.execute(
    `CREATE TABLE IF NOT EXISTS payload_migrations (
      id integer PRIMARY KEY NOT NULL,
      name text,
      batch numeric,
      updated_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
      created_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
    )`,
  )

  const dev = await client.execute("DELETE FROM payload_migrations WHERE name = 'dev' AND batch = -1")
  const existing = await client.execute({ sql: 'SELECT 1 FROM payload_migrations WHERE name = ?', args: [baseline] })
  if (existing.rows.length) {
    console.log(`Baseline ${baseline} already recorded.`)
  } else {
    await client.execute({ sql: 'INSERT INTO payload_migrations (name, batch) VALUES (?, 1)', args: [baseline] })
    console.log(`Recorded baseline ${baseline} (batch 1).`)
  }
  if (dev.rowsAffected) console.log('Removed leftover dev-mode push marker.')
}

main().finally(() => client.close())

import { tmpdir } from 'node:os'
import path from 'node:path'

import { config as loadEnv } from 'dotenv'

loadEnv()

/**
 * Throwaway MongoDB database for int tests; never the real one.
 *
 * The server comes from `INT_DATABASE_URL`, falling back to `DATABASE_URL` (.env). Only the
 * database name is replaced, so the same cluster and credentials are used. Concurrent runs must not
 * share a database: the global setup drops it. Give each run its own name with `INT_DB_NAME=my-run`
 * (default: `ooo-int-test`).
 */
const base = process.env.INT_DATABASE_URL || process.env.DATABASE_URL || 'mongodb://127.0.0.1:27017/ooo'
const match = /^(mongodb(?:\+srv)?:\/\/[^/?]+)(?:\/([^?]*))?(\?.*)?$/.exec(base)
if (!match) throw new Error('DATABASE_URL must be a mongodb:// or mongodb+srv:// connection string')

export const intDbName = process.env.INT_DB_NAME || 'ooo-int-test'
if (intDbName === (match[2] || '')) {
  throw new Error('INT_DB_NAME must never equal the database in DATABASE_URL')
}
export const intDbUrl = `${match[1]}/${intDbName}${match[3] ?? ''}`

/** Uploads from int tests (and the init seed's hero downloads) go here, never into the real ./media. */
export const intMediaDir = path.join(tmpdir(), `${intDbName}-media`)

import { tmpdir } from 'node:os'
import path from 'node:path'

/**
 * Throwaway SQLite file for int tests; never the real ooo.db.
 *
 * Concurrent vitest runs (several agents, or a watcher plus a CI-style run) must not share this
 * file: the global setup deletes and re-migrates it. Give each run its own, either with
 * `TMPDIR=$(mktemp -d)` (the default location follows os.tmpdir()) or `INT_DB_NAME=my-run.db`
 * (a bare name lands in the temp dir; an absolute path is used as is).
 */
const name = process.env.INT_DB_NAME || 'ooo-int-test.db'
export const intDbPath = path.isAbsolute(name) ? name : path.join(tmpdir(), name)
if (path.basename(intDbPath) === 'ooo.db') {
  throw new Error('INT_DB_NAME must never point at the real ooo.db')
}
export const intDbUrl = `file:${intDbPath}`

/** Uploads from int tests (and the init seed's hero downloads) go here, never into the real ./media. */
export const intMediaDir = path.join(tmpdir(), `${path.basename(name, '.db')}-media`)

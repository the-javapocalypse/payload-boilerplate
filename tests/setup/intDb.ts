import { tmpdir } from 'node:os'
import path from 'node:path'

/** Throwaway SQLite file for int tests; never the real ooo.db. */
export const intDbPath = path.join(tmpdir(), 'ooo-int-test.db')
export const intDbUrl = `file:${intDbPath}`

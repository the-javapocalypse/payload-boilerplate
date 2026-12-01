import { spawnSync } from 'node:child_process'

import { testUser } from './testUser'

export { testUser }

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// The dev server holds the SQLite file (rollback-journal mode), so this separate process can hit
// SQLITE_BUSY while the server writes (e.g. an autosave). Retry briefly instead of failing the run.
async function run(...args: string[]): Promise<void> {
  let last = ''
  for (let attempt = 0; attempt < 6; attempt++) {
    const result = spawnSync('npx', ['tsx', 'tests/helpers/userCli.ts', ...args], {
      encoding: 'utf8',
      env: { ...process.env, NODE_OPTIONS: '--no-deprecation' },
    })
    if (result.status === 0) return
    last = `${result.stdout}\n${result.stderr}`
    if (!/SQLITE_BUSY|database is locked/i.test(last)) break
    await sleep(1000 * (attempt + 1))
  }
  throw new Error(`e2e cli ${args.join(' ')} failed:\n${last}`)
}

/** Creates a fresh dedicated test user (replacing a leftover one with the same email). */
export async function seedTestUser(): Promise<void> {
  await run('create')
}

/** Deletes only the dedicated test user. */
export async function cleanupTestUser(): Promise<void> {
  await run('delete')
}

/** Deletes untouched empty drafts (no title, no slug; never id 6) created at/after `since`. */
export async function sweepEmptyDrafts(since: string): Promise<void> {
  await run('sweep-empty', since)
}

/** Deletes leftover e2e comments, forms (and their submissions), synced patterns and redirects. Run after sweepE2eDocs. */
export async function sweepPublicSubmissions(): Promise<void> {
  await run('sweep-forms')
}

/** Hard-deletes any leftover disposable docs (slug starting `e2e-`) in pages and posts. */
export async function sweepE2eDocs(): Promise<void> {
  await run('sweep')
}

import { spawnSync } from 'node:child_process'

import { testUser } from './testUser'

export { testUser }

function run(action: 'create' | 'delete' | 'sweep'): void {
  const result = spawnSync('npx', ['tsx', 'tests/helpers/userCli.ts', action], {
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '--no-deprecation' },
  })
  if (result.status !== 0) {
    throw new Error(`e2e user ${action} failed:\n${result.stdout}\n${result.stderr}`)
  }
}

/** Creates a fresh dedicated test user (replacing a leftover one with the same email). */
export async function seedTestUser(): Promise<void> {
  run('create')
}

/** Deletes only the dedicated test user. */
export async function cleanupTestUser(): Promise<void> {
  run('delete')
}

/** Deletes an untouched (no title, no slug) draft that opening "create new post" autosaved. */
export async function deleteEmptyPost(id: number): Promise<void> {
  const result = spawnSync('npx', ['tsx', 'tests/helpers/userCli.ts', 'delete-empty-post', String(id)], {
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '--no-deprecation' },
  })
  if (result.status !== 0) {
    throw new Error(`delete-empty-post ${id} failed:\n${result.stdout}\n${result.stderr}`)
  }
}

/** Hard-deletes any leftover disposable docs (slug starting `e2e-`) in pages and posts. */
export async function sweepE2eDocs(): Promise<void> {
  run('sweep')
}

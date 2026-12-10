import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'

import { intDbPath, intDbUrl } from './intDb'

function removeDb() {
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    rmSync(`${intDbPath}${suffix}`, { force: true })
  }
}

/** Creates a fresh DB under the OS temp dir and applies the versioned migrations to it. */
export function setup() {
  removeDb()
  // `payload migrate` sometimes exits 13 on Node 22.17 (unsettled top-level await), more often
  // under load from parallel runs; a retry on a fresh file is reliable.
  let result = spawnSync('npm', ['run', 'migrate'], { env: { ...process.env, DATABASE_URL: intDbUrl }, encoding: 'utf8' })
  for (let attempt = 1; result.status !== 0 && attempt < 3; attempt++) {
    removeDb()
    result = spawnSync('npm', ['run', 'migrate'], { env: { ...process.env, DATABASE_URL: intDbUrl }, encoding: 'utf8' })
  }
  if (result.status !== 0) {
    throw new Error(`Migrating the int test database failed:\n${result.stdout}\n${result.stderr}`)
  }
}

export function teardown() {
  removeDb()
}

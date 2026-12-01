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
  const result = spawnSync('npm', ['run', 'migrate'], {
    env: { ...process.env, DATABASE_URL: intDbUrl },
    encoding: 'utf8',
  })
  if (result.status !== 0) {
    throw new Error(`Migrating the int test database failed:\n${result.stdout}\n${result.stderr}`)
  }
}

export function teardown() {
  removeDb()
}

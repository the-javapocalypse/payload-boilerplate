import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { RUN_STAMP } from './runStamp'
import { createSharedSession } from './session'
import { seedTestUser, sweepE2eDocs, sweepEmptyDrafts, sweepPublicSubmissions } from './seedUser'

const BASE = 'http://localhost:3000'

// The dev server compiles each route on first hit; do that once, serially, so no test pays for it.
async function warmUp(): Promise<void> {
  const paths = [
    '/',
    '/posts/does-not-exist',
    '/does-not-exist',
    '/admin/login',
    '/admin',
    '/admin/themes',
    '/admin/collections/posts',
    '/next/preview',
    '/api/globals/themes',
    '/api/posts?limit=1',
  ]
  for (const p of paths) {
    try {
      await fetch(BASE + p, { redirect: 'manual', signal: AbortSignal.timeout(90_000) })
    } catch {
      // best effort
    }
  }
}

// Runs once before the whole e2e run: sweep leftovers, then create the one shared test user.
export default async function globalSetup(): Promise<void> {
  await sweepPublicSubmissions()
  await sweepE2eDocs()
  // Empty drafts leaked by a previous (crashed) run: anything created since that run started.
  if (existsSync(RUN_STAMP)) {
    const previous = readFileSync(RUN_STAMP, 'utf8').trim()
    if (previous) await sweepEmptyDrafts(previous)
  }
  mkdirSync(path.dirname(RUN_STAMP), { recursive: true })
  writeFileSync(RUN_STAMP, new Date(Date.now() - 2000).toISOString())
  await seedTestUser()
  await warmUp()
  await createSharedSession()
}

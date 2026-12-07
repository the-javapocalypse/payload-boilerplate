import { existsSync, readFileSync, writeFileSync } from 'node:fs'

import { RUN_STAMP } from './runStamp'
import { cleanupTestUser, sweepE2eDocs, sweepEmptyDrafts, sweepPublicSubmissions } from './seedUser'

// Runs once after the whole e2e run: remove the shared test user and any leftover e2e docs.
export default async function globalTeardown(): Promise<void> {
  try {
    await sweepPublicSubmissions()
    await sweepE2eDocs()
    if (existsSync(RUN_STAMP)) {
      const since = readFileSync(RUN_STAMP, 'utf8').trim()
      if (since) await sweepEmptyDrafts(since)
      writeFileSync(RUN_STAMP, '') // swept cleanly: nothing left for the next setup to chase
    }
  } finally {
    await cleanupTestUser()
  }
}

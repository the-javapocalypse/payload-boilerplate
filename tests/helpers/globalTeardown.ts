import { cleanupTestUser, sweepE2eDocs } from './seedUser'

// Runs once after the whole e2e run: remove the shared test user and any leftover e2e docs.
export default async function globalTeardown(): Promise<void> {
  try {
    await sweepE2eDocs()
  } finally {
    await cleanupTestUser()
  }
}

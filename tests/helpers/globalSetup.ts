import { seedTestUser, sweepE2eDocs } from './seedUser'

// Runs once before the whole e2e run: sweep leftovers, then create the one shared test user.
export default async function globalSetup(): Promise<void> {
  await sweepE2eDocs()
  await seedTestUser()
}

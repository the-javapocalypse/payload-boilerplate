import { sweepE2eDocs } from './seedUser'

// Runs before and after the whole e2e run, so leaks from earlier crashed runs self-heal.
export default async function globalSweep(): Promise<void> {
  await sweepE2eDocs()
}

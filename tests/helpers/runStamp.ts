import path from 'node:path'

/** File holding the ISO time the current/last e2e run started (outside test-results, which Playwright wipes; used to sweep leaked empty drafts). */
export const RUN_STAMP = path.resolve('node_modules', '.cache', 'e2e-run-start')

import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

import { intDbUrl } from './tests/setup/intDb'

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    // node, not jsdom: jsdom's realm breaks the Uint8Array check in Payload's image resizing.
    environment: 'node',
    // int specs share one SQLite file (and onInit seeds it), so run files one at a time.
    fileParallelism: false,
    setupFiles: ['./vitest.setup.ts'],
    // The presets plugin does a bare `import ... from '../package.json'`, which Node ESM rejects.
    server: { deps: { inline: [/@focus-reactive\/payload-plugin-presets/] } },
    globalSetup: ['./tests/setup/global.ts'],
    include: ['tests/int/**/*.int.spec.ts', 'tests/unit/**/*.spec.ts'],
    // Always a throwaway DB; dotenv does not override values that are already set.
    env: {
      DATABASE_URL: intDbUrl,
      PAYLOAD_SECRET: process.env.PAYLOAD_SECRET || 'int-test-secret',
      PREVIEW_SECRET: process.env.PREVIEW_SECRET || 'int-test-preview',
    },
  },
})

import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

/** Extra hostnames allowed to use the dev server (HMR etc.), e.g. a phone on the same Wi-Fi. Private LAN ranges are always allowed. */
const devOrigins = (process.env.DEV_ORIGINS ?? '').split(',').map((entry) => entry.trim()).filter(Boolean)

const nextConfig: NextConfig = {
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.*.*.*', '*.local', ...devOrigins],
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  // jsdom (HTML to Lexical in the feed importer) loads files at runtime and must not be bundled.
  serverExternalPackages: ['jsdom'],
  turbopack: {
    root: path.resolve(dirname),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })

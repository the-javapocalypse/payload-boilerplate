// Builds the Add block drawer thumbnails (880x576 JPEG, shown at about 231x151) into
// public/blocks/<slug>.jpg: a realistic miniature of each block with sample copy and photos.
// Usage: npm run blocks:previews   (needs Chrome: Playwright channel 'chrome'; fonts: Didot and
// Avenir Next on macOS, with serif/sans fallbacks elsewhere). Commit the JPEGs it writes.
// Add a look for a new block slug in scripts/block-previews/render.ts.
import { mkdirSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { chromium } from '@playwright/test'

import { HEIGHT, SCALE, WIDTH, blockSlugs, renderBlockPreview } from './block-previews/render'

const out = path.resolve('public/blocks')
const tmp = path.join(os.tmpdir(), 'block-previews')
mkdirSync(out, { recursive: true })
mkdirSync(tmp, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ deviceScaleFactor: SCALE, viewport: { height: HEIGHT, width: WIDTH } })
for (const slug of blockSlugs) {
  const html = path.join(tmp, `${slug}.html`)
  writeFileSync(html, renderBlockPreview(slug))
  await page.goto(pathToFileURL(html).href)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: path.join(out, `${slug}.jpg`), quality: 90, type: 'jpeg' })
  console.log(`wrote public/blocks/${slug}.jpg`)
}
await browser.close()

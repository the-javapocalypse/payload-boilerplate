// Builds the preset preview thumbnails (1200x800 PNG) into public/presets/<slug>.png.
// Usage: npm run presets:previews   (needs Chrome: Playwright channel 'chrome'; fonts: Didot and
// Avenir Next on macOS, with serif/sans fallbacks elsewhere). Commit the PNGs it writes.
import { mkdirSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { chromium } from '@playwright/test'

import { catalogPresets, classicPresets } from '../src/presetCatalog'
import { HEIGHT, WIDTH, renderPreview, type SliceLook } from './preset-previews/render'

/** Per preset, one look per block (photo, palette, tone). Photos live in public/presets/photos. */
const looks: Record<string, SliceLook[]> = {
  'classic-intro': [{ photo: 'terrace-loungers.jpg', tone: 'ivory' }],
  'classic-cover': [{ photo: 'dining.jpg' }],
  'classic-offset-quote': [{ tone: 'dark' }],
  'classic-two-columns': [{ tone: 'ivory' }],
  'classic-gallery': [{ tone: 'dark' }, { photo: 'dining.jpg' }, { photo: 'desert-suite.jpg' }],
  'classic-cta': [{ tone: 'ivory' }],
  'hero-cinematic-cover': [{ photo: 'clifftop-sea.jpg' }],
  'hero-house-on-the-headland': [{ photo: 'desert-suite.jpg' }],
  'destination-kyoto-in-the-rain': [{ photo: 'dining.jpg' }],
  'story-editorial-introduction': [{ photo: 'terrace-loungers.jpg', tone: 'ivory' }],
  'story-made-by-hand': [{ palette: 'sand', tone: 'ivory' }],
  'story-quieter-way-to-arrive': [{ photo: 'sunset-pool.jpg', tone: 'dark' }],
  'story-two-voices': [{ tone: 'dark' }],
  'gallery-collection-pair': [{ tone: 'ivory' }, { photo: 'desert-suite.jpg' }, { photo: 'sunset-pool.jpg' }],
  'gallery-collection-trio': [{ tone: 'dark' }, { photo: 'terrace-loungers.jpg' }, { photo: 'clifftop-sea.jpg' }, { photo: 'dining.jpg' }],
  'gallery-four-moods': [{ tone: 'ivory' }, { photo: 'terrace-loungers.jpg' }, { photo: 'clifftop-sea.jpg' }, { photo: 'sunset-pool.jpg' }, { palette: 'night' }],
  'cta-private-membership': [{ tone: 'dark' }],
  'cta-private-concierge': [{ tone: 'ivory' }],
  'cta-dispatch-newsletter': [{ tone: 'dark' }],
  'closing-signature': [{ tone: 'dark' }],
  'quote-philosophy': [{ tone: 'ivory' }],
  'statement-our-promise': [{ tone: 'dark' }],
}

const out = path.resolve('public/presets')
const tmp = path.join(os.tmpdir(), 'preset-previews')
mkdirSync(out, { recursive: true })
mkdirSync(tmp, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { height: HEIGHT, width: WIDTH } })
for (const preset of [...classicPresets, ...catalogPresets]) {
  const html = path.join(tmp, `${preset.slug}.html`)
  writeFileSync(html, renderPreview([preset.block], looks[preset.slug] ?? []))
  await page.goto(pathToFileURL(html).href)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: path.join(out, `${preset.slug}.png`) })
  console.log(`wrote public/presets/${preset.slug}.png`)
}
await browser.close()

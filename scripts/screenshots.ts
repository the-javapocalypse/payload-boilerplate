/**
 * Full-page screenshots of the public site at 1280px wide, for before/after visual comparison.
 * Usage: npx tsx scripts/screenshots.ts <outDir> [baseURL]
 * Uses the system Chrome (`channel: 'chrome'`). Override with PW_CHANNEL.
 */
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

import { chromium } from '@playwright/test'

export const SCREENSHOT_PAGES: { name: string; url: string }[] = [
  { name: 'home', url: '/' },
  { name: 'post-monday', url: '/posts/the-monday-that-never-started' },
  { name: 'post-cafes', url: '/posts/three-cafes-that-will-let-you-stay' },
  { name: 'about', url: '/about' },
  { name: 'category-field-notes', url: '/?category=field-notes' },
  { name: '404', url: '/nope' },
]

async function main() {
  const outDir = path.resolve(process.argv[2] ?? 'screenshots')
  const baseURL = process.argv[3] ?? 'http://localhost:3000'
  await mkdir(outDir, { recursive: true })

  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' })
  const context = await browser.newContext({
    baseURL,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    viewport: { width: 1280, height: 900 },
  })
  const page = await context.newPage()

  for (const { name, url } of SCREENSHOT_PAGES) {
    const response = await page.goto(url, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(() =>
      Promise.all(Array.from(document.images, (img) => img.decode().catch(() => undefined))),
    )
    await page.addStyleTag({
      content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}nextjs-portal{display:none!important}',
    })
    const file = path.join(outDir, `${name}.png`)
    await page.screenshot({ fullPage: true, path: file })
    console.log(`${response?.status()} ${url} -> ${file}`)
  }

  await browser.close()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

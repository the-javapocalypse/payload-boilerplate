/**
 * Pixel-compares two screenshot directories made by scripts/screenshots.ts.
 * Usage: npx tsx scripts/compare-screenshots.ts <dirA> <dirB>
 * Decodes PNGs in headless Chrome (no pngjs/pixelmatch dependency). Exits 1 when any page
 * differs by more than 0.1% of its pixels or has different dimensions.
 */
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import { chromium } from '@playwright/test'

const THRESHOLD_PERCENT = 0.1

async function main() {
  const [dirA, dirB] = process.argv.slice(2).map((dir) => path.resolve(dir))
  if (!dirA || !dirB) throw new Error('Usage: compare-screenshots.ts <dirA> <dirB>')

  const files = (await readdir(dirA)).filter((file) => file.endsWith('.png')).sort()
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' })
  const page = await browser.newPage()
  // tsx (esbuild keepNames) wraps inner functions in __name(); the browser context needs a stub.
  await page.evaluate('window.__name = (fn) => fn')
  let failed = false

  for (const file of files) {
    const a = (await readFile(path.join(dirA, file))).toString('base64')
    let b: string
    try {
      b = (await readFile(path.join(dirB, file))).toString('base64')
    } catch {
      console.log(`MISSING   ${file}`)
      failed = true
      continue
    }
    if (a === b) {
      console.log(`IDENTICAL ${file}`)
      continue
    }
    const result = await page.evaluate(async ([x, y]) => {
      const load = async (data: string) => {
        const blob = await (await fetch(`data:image/png;base64,${data}`)).blob()
        const bitmap = await createImageBitmap(blob)
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(bitmap, 0, 0)
        return ctx.getImageData(0, 0, bitmap.width, bitmap.height)
      }
      const [ia, ib] = await Promise.all([load(x), load(y)])
      if (ia.width !== ib.width || ia.height !== ib.height) {
        return { sameSize: false, dims: [ia.width, ia.height, ib.width, ib.height] }
      }
      let diff = 0
      let maxDelta = 0
      let minY = Infinity
      let maxY = -1
      for (let i = 0; i < ia.data.length; i += 4) {
        if (
          ia.data[i] !== ib.data[i] ||
          ia.data[i + 1] !== ib.data[i + 1] ||
          ia.data[i + 2] !== ib.data[i + 2]
        ) {
          diff++
          maxDelta = Math.max(
            maxDelta,
            Math.abs(ia.data[i] - ib.data[i]),
            Math.abs(ia.data[i + 1] - ib.data[i + 1]),
            Math.abs(ia.data[i + 2] - ib.data[i + 2]),
          )
          const row = Math.floor(i / 4 / ia.width)
          minY = Math.min(minY, row)
          maxY = Math.max(maxY, row)
        }
      }
      return { sameSize: true, diff, maxDelta, total: ia.width * ia.height, minY, maxY }
    }, [a, b] as const)

    if (!result.sameSize) {
      console.log(`SIZE DIFF ${file} ${JSON.stringify(result.dims)}`)
      failed = true
      continue
    }
    const percent = ((result.diff ?? 0) / (result.total ?? 1)) * 100
    const bad = percent > THRESHOLD_PERCENT
    if (bad) failed = true
    console.log(
      `${bad ? 'DIFFERENT' : 'MINOR    '} ${file} ${result.diff} px (${percent.toFixed(4)}%) rows ${result.minY}-${result.maxY}, max channel delta ${result.maxDelta}`,
    )
  }

  await browser.close()
  process.exit(failed ? 1 : 0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

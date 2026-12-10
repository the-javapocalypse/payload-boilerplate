// Builds the favicon, icon and OG assets in public/brand from the ITP logo SVGs there.
// Usage: node scripts/build-brand-assets.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const dir = path.resolve('public/brand')
const black = readFileSync(path.join(dir, 'itp-logo-black.svg'), 'utf8')
const white = readFileSync(path.join(dir, 'itp-logo-white.svg'), 'utf8')
const paths = black.match(/<path[\s\S]*<\/path>/)?.[0].replace(/ fill="[^"]*"/g, '') ?? ''
// The boxed "ITP" mark is the left part of the 760x254 lockup.
const MARK_VIEWBOX = '-4 -4 360 262'

const markSvg = (fill, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 -68 390 390" width="512" height="512">${
    bg ? `<rect x="-30" y="-68" width="390" height="390" fill="${bg}"/>` : ''
  }<g fill="${fill}">${paths}</g></svg>`

// Scalable favicon that follows the browser's light/dark scheme.
writeFileSync(
  path.join(dir, 'icon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VIEWBOX}"><style>path{fill:#231f20}@media (prefers-color-scheme:dark){path{fill:#fff}}</style>${paths}</svg>\n`,
)
// Raster fallbacks sit on a solid square so they stay visible on any tab colour.
for (const [name, size] of [['favicon-32.png', 32], ['favicon-192.png', 192], ['apple-touch-icon.png', 180], ['favicon-512.png', 512]]) {
  await sharp(Buffer.from(markSvg('#ffffff', '#111111')), { density: 300 }).resize(size, size).png().toFile(path.join(dir, name))
}
// .ico with a single 32x32 PNG image.
const png32 = readFileSync(path.join(dir, 'favicon-32.png'))
const header = Buffer.alloc(22)
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4)
header.writeUInt8(32, 6); header.writeUInt8(32, 7); header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12)
header.writeUInt32LE(png32.length, 14); header.writeUInt32LE(22, 18)
writeFileSync(path.join(dir, 'favicon.ico'), Buffer.concat([header, png32]))
// 1200x630 share image: black logo centred on white.
const logo = await sharp(Buffer.from(black), { density: 300 }).resize({ width: 760 }).png().toBuffer()
await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#ffffff' } })
  .composite([{ input: logo, gravity: 'centre' }])
  .png()
  .toFile(path.join(dir, 'og-image.png'))
console.log('brand assets written to', dir)

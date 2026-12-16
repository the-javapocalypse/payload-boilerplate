/**
 * Fills the ad system with demo custom ads: fictional brands on Picsum (Unsplash) photos, composed with sharp.
 * Switches the Billboard, Mobile sticky banner, Interstitial, Sidebar MPU and Sidebar half page placements and the
 * ad-settings inread and interstitial groups to custom ads, and turns ads on. Re-running updates in place.
 *
 * Usage:
 *   npx payload run scripts/seed-demo-ads.ts            # create or update the demo ads
 *   npx payload run scripts/seed-demo-ads.ts -- --remove # delete the demo ads and media, back to Google
 * (`payload run` drops flags placed before the separator, so `--remove` needs the `--`.)
 *
 * Test against a scratch database only, e.g.:
 *   DATABASE_URL=mongodb://127.0.0.1:27019/ooo-demo-ads S3_BUCKET= npx payload run scripts/seed-demo-ads.ts
 */
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'

import config from '../src/payload.config'

type Format = { width: number; height: number }
type Layout = 'bar' | 'side' | 'bottom'
type Target = 'billboard' | 'sticky' | 'interstitial' | 'sidebar-mpu' | 'sidebar-half' | 'inread'
type Ad = { brand: string; offer: string; cta: string; accent: string }
type Image = { key: string; seed: string; size: Format; layout?: Layout }
type Spec = Ad & {
  key: string
  target: Target
  size: Format
  seed: string
  slotTypes: string[]
  weight: number
  scheduled: boolean
  mobile?: Image
}

const PREFIX = 'Demo – '
const DAY_MS = 24 * 60 * 60 * 1000
const MEDIA_PREFIX = 'demo-ad-'

/** Where each target goes: a placement (by slotIndex) and/or an ad-settings group. */
const TARGETS: Record<Target, { placement?: string; group?: 'inread' | 'interstitial' }> = {
  billboard: { placement: '1' },
  sticky: { placement: '2' },
  interstitial: { placement: '3', group: 'interstitial' },
  'sidebar-mpu': { placement: '6' },
  'sidebar-half': { placement: '4' },
  inread: { group: 'inread' },
}

const SPECS: Spec[] = [
  {
    key: 'azure-coast-970x250', target: 'billboard', brand: 'Azure Coast Resorts', offer: 'Seaside suites from $189 a night',
    cta: 'Book now', accent: '#8fd3c1', size: { width: 970, height: 250 }, seed: 'azure-coast-desk', slotTypes: ['banner970x250'],
    weight: 3, scheduled: false, mobile: { key: 'azure-coast-970x250-mobile', seed: 'azure-coast-mobile', size: { width: 320, height: 150 }, layout: 'bottom' },
  },
  {
    key: 'atlas-watches-970x250', target: 'billboard', brand: 'Atlas Watches', offer: 'Swiss-made chronographs, 20% off',
    cta: 'Shop the edit', accent: '#e9c46a', size: { width: 970, height: 250 }, seed: 'atlas-watches-desk', slotTypes: ['banner970x250'],
    weight: 1, scheduled: true, mobile: { key: 'atlas-watches-970x250-mobile', seed: 'atlas-watches-mobile', size: { width: 320, height: 150 }, layout: 'bottom' },
  },
  {
    key: 'saffron-air-320x50', target: 'sticky', brand: 'Saffron Air', offer: '', cta: 'Book fares', accent: '#f4a261',
    size: { width: 320, height: 50 }, seed: 'saffron-air-bar', slotTypes: ['banner320x50'], weight: 2, scheduled: false,
  },
  {
    key: 'noor-fragrance-320x50', target: 'sticky', brand: 'Noor Fragrance', offer: '', cta: 'Shop now', accent: '#e9c46a',
    size: { width: 320, height: 50 }, seed: 'noor-fragrance-bar', slotTypes: ['banner320x50'], weight: 1, scheduled: true,
  },
  {
    key: 'maison-verde-300x250', target: 'sidebar-mpu', brand: 'Maison Verde', offer: 'Spring linen, new in', cta: 'Shop the edit',
    accent: '#8fd3c1', size: { width: 300, height: 250 }, seed: 'maison-verde-mpu', slotTypes: ['banner300x250'], weight: 2, scheduled: false,
  },
  {
    key: 'quill-lane-300x250', target: 'sidebar-mpu', brand: 'Quill Lane Stationers', offer: 'Handmade notebooks, 2 for 1', cta: 'Shop now',
    accent: '#ffd300', size: { width: 300, height: 250 }, seed: 'quill-lane-mpu', slotTypes: ['banner300x250'], weight: 1, scheduled: true,
  },
  {
    key: 'fennel-ember-300x600', target: 'sidebar-half', brand: 'Fennel & Ember Kitchens', offer: 'Cook like a local', cta: 'See recipes',
    accent: '#f4a261', size: { width: 300, height: 600 }, seed: 'fennel-ember-half', slotTypes: ['banner300x600'], weight: 2, scheduled: false,
  },
  {
    key: 'orbit-lumen-300x600', target: 'sidebar-half', brand: 'Orbit Lumen Audio', offer: 'Wireless earbuds, 30-hour battery', cta: 'Listen now',
    accent: '#8fd3c1', size: { width: 300, height: 600 }, seed: 'orbit-lumen-half', slotTypes: ['banner300x600'], weight: 1, scheduled: true,
  },
  {
    key: 'kestrel-motors-750x450', target: 'interstitial', brand: 'Kestrel Motors', offer: 'The all-new Kestrel X, from $39,900', cta: 'Book a test drive',
    accent: '#ffd300', size: { width: 750, height: 450 }, seed: 'kestrel-motors-interstitial', slotTypes: ['banner750x450'], weight: 3, scheduled: false,
    mobile: { key: 'kestrel-motors-750x450-mobile', seed: 'kestrel-motors-mobile', size: { width: 320, height: 480 }, layout: 'bottom' },
  },
  {
    key: 'saffron-air-750x450', target: 'interstitial', brand: 'Saffron Air', offer: 'Lisbon from $299 return', cta: 'Book flights',
    accent: '#f4a261', size: { width: 750, height: 450 }, seed: 'saffron-air-interstitial', slotTypes: ['banner750x450'], weight: 1, scheduled: true,
    mobile: { key: 'saffron-air-750x450-mobile', seed: 'saffron-air-mobile', size: { width: 320, height: 480 }, layout: 'bottom' },
  },
  {
    key: 'juniper-oak-700x400', target: 'inread', brand: 'Juniper & Oak Coffee', offer: 'Single-origin beans, roasted weekly', cta: 'Shop the roast',
    accent: '#e9c46a', size: { width: 700, height: 400 }, seed: 'juniper-oak-inread', slotTypes: ['inread1'], weight: 2, scheduled: false,
  },
  {
    key: 'tidewater-300x252', target: 'inread', brand: 'Tidewater Travel Insurance', offer: 'Cover for trips, from $9 a week', cta: 'Get a quote',
    accent: '#8fd3c1', size: { width: 300, height: 252 }, seed: 'tidewater-inread', slotTypes: ['inread2', 'inread3', 'inread4', 'inread5'],
    weight: 1, scheduled: true,
  },
]

const FONT = 'font-family="Helvetica Neue, Helvetica, Arial, sans-serif"'

const esc = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

/** Largest size (up to max, not below min) at which `text` fits `width`, using a rough average glyph width. */
const fit = (text: string, max: number, width: number, min = 8) => Math.max(min, Math.min(max, width / (text.length * 0.58)))

/** Sponsored tag, brand, offer and button stacked from `top`. Call with top 0 to measure the height. */
function textBlock(ad: Ad, x: number, top: number, width: number, maxBrand: number, pad: number) {
  const tagSize = Math.min(11, Math.max(8, maxBrand * 0.3))
  const tagWidth = 'Sponsored'.length * tagSize * 0.6 + tagSize * 1.2
  const tagHeight = tagSize * 1.9
  const brand = fit(ad.brand, maxBrand, width)
  const offer = fit(ad.offer, brand * 0.55, width, 9)
  const cta = Math.max(10, Math.min(20, brand * 0.45))
  const ctaWidth = ad.cta.length * cta * 0.62 + cta * 1.6
  const ctaHeight = cta * 2.1
  const gap = pad * 0.7
  const height = tagHeight + gap + brand * 1.15 + gap * 0.5 + offer * 1.3 + gap + ctaHeight

  let y = top
  const parts = [
    `<rect x="${x}" y="${y}" width="${tagWidth}" height="${tagHeight}" rx="${tagHeight / 2}" fill="#000" fill-opacity="0.6"/>`,
    `<text x="${x + tagWidth / 2}" y="${y + tagHeight * 0.7}" text-anchor="middle" font-size="${tagSize}" fill="#fff" ${FONT}>Sponsored</text>`,
  ]
  y += tagHeight + gap
  parts.push(`<text x="${x}" y="${y + brand * 0.9}" font-size="${brand}" font-weight="700" fill="#fff" ${FONT}>${esc(ad.brand)}</text>`)
  y += brand * 1.15 + gap * 0.5
  if (ad.offer) parts.push(`<text x="${x}" y="${y + offer * 0.9}" font-size="${offer}" fill="#f2f2f2" ${FONT}>${esc(ad.offer)}</text>`)
  y += offer * 1.3 + gap
  parts.push(
    `<rect x="${x}" y="${y}" width="${ctaWidth}" height="${ctaHeight}" rx="${ctaHeight / 2}" fill="${ad.accent}"/>`,
    `<text x="${x + ctaWidth / 2}" y="${y + ctaHeight / 2 + cta * 0.35}" text-anchor="middle" font-size="${cta}" font-weight="700" fill="#111111" ${FONT}>${esc(ad.cta)}</text>`,
  )
  return { height, svg: parts.join('') }
}

/** SVG overlay drawn in logical units and rasterised at 2x (viewBox keeps the layout). */
function overlay(size: Format, ad: Ad, layout: Layout): string {
  const { width: w, height: h } = size
  const pad = Math.max(6, Math.round(Math.min(w, h) * 0.05))
  let body: string

  if (layout === 'bar') {
    const cta = h * 0.26
    const ctaWidth = ad.cta.length * cta * 0.62 + cta * 1.6
    const ctaHeight = cta * 2.1
    const x = w - pad - ctaWidth
    body =
      `<rect width="${w}" height="${h}" fill="#000" fill-opacity="0.55"/>` +
      `<text x="${pad}" y="${h * 0.3}" font-size="8" fill="#ddd" ${FONT}>Sponsored</text>` +
      `<text x="${pad}" y="${h * 0.82}" font-size="${fit(ad.brand, h * 0.3, x - pad * 2)}" font-weight="700" fill="#fff" ${FONT}>${esc(ad.brand)}</text>` +
      `<rect x="${x}" y="${(h - ctaHeight) / 2}" width="${ctaWidth}" height="${ctaHeight}" rx="${ctaHeight / 2}" fill="${ad.accent}"/>` +
      `<text x="${x + ctaWidth / 2}" y="${h / 2 + cta * 0.35}" text-anchor="middle" font-size="${cta}" font-weight="700" fill="#111111" ${FONT}>${esc(ad.cta)}</text>`
    return svgDoc(size, body)
  }

  const panel = layout === 'side' ? w * 0.5 : w
  const inset = pad * 1.5
  const width = panel - inset * 2
  const maxBrand = layout === 'side' ? Math.min(h * 0.16, 60) : Math.min(h * 0.11, 60)
  const measured = textBlock(ad, inset, 0, width, maxBrand, pad)
  if (layout === 'side') {
    const top = (h - measured.height) / 2
    body = `<rect width="${panel}" height="${h}" fill="#000" fill-opacity="0.55"/>` + textBlock(ad, inset, top, width, maxBrand, pad).svg
  } else {
    const top = h - measured.height - pad * 2
    body = `<rect y="${top - pad}" width="${w}" height="${h - top + pad}" fill="#000" fill-opacity="0.6"/>` + textBlock(ad, inset, top, width, maxBrand, pad).svg
  }
  return svgDoc(size, body)
}

const svgDoc = (size: Format, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width * 2}" height="${size.height * 2}" viewBox="0 0 ${size.width} ${size.height}">${body}</svg>`

/** Layout by shape: thin strip, wide panel on the left, or a panel along the bottom. */
const layoutFor = (size: Format): Layout => (size.height <= 60 ? 'bar' : size.width / size.height >= 1.5 ? 'side' : 'bottom')

async function fetchPhoto(seed: string, width: number, height: number): Promise<Buffer> {
  const url = `https://picsum.photos/seed/${seed}/${width}/${height}`
  const response = await fetch(url)
  const type = response.headers.get('content-type') ?? ''
  if (!response.ok || !type.startsWith('image/')) throw new Error(`Photo ${url} failed: ${response.status} ${type}`)
  return Buffer.from(await response.arrayBuffer())
}

/** Finds the demo image by its alt key, or fetches a photo, composes the ad and uploads it. */
async function ensureMedia(payload: Payload, image: Image, ad: Ad): Promise<string> {
  const alt = `${MEDIA_PREFIX}${image.key}`
  const found = await payload.find({ collection: 'media', where: { alt: { equals: alt } }, depth: 0, limit: 1, pagination: false })
  if (found.docs[0]) return String(found.docs[0].id)

  const { width, height } = image.size
  const photo = await fetchPhoto(image.seed, width * 2, height * 2)
  const data = await sharp(photo)
    .resize(width * 2, height * 2, { fit: 'cover' })
    .composite([{ input: Buffer.from(overlay(image.size, ad, image.layout ?? layoutFor(image.size))) }])
    .jpeg({ quality: 85 })
    .toBuffer()
  const doc = await payload.create({
    collection: 'media',
    data: { alt },
    file: { data, mimetype: 'image/jpeg', name: `${alt}.jpg`, size: data.length },
  })
  return String(doc.id)
}

const brandSlug = (brand: string) => brand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const creativeName = (spec: Spec) => `${PREFIX}${spec.brand} ${spec.size.width}x${spec.size.height}`

/** Creates the creative, or updates the one with the same name. */
async function upsertCreative(payload: Payload, spec: Spec, slotIds: Map<string, string>, mediaId: string, mobileId?: string): Promise<string> {
  const now = Date.now()
  const data = {
    name: creativeName(spec),
    enabled: true,
    media: mediaId,
    mobileMedia: mobileId ?? null,
    clickUrl: `https://example.com/${brandSlug(spec.brand)}`,
    openInNewTab: true,
    altText: spec.offer ? `${spec.brand}: ${spec.offer}` : spec.brand,
    weight: spec.weight,
    startAt: spec.scheduled ? new Date(now - DAY_MS).toISOString() : null,
    endAt: spec.scheduled ? new Date(now + 365 * DAY_MS).toISOString() : null,
    slotTypes: spec.slotTypes.map((name) => slotIds.get(name) ?? ''),
  }
  const found = await payload.find({ collection: 'ad-creatives', where: { name: { equals: data.name } }, depth: 0, limit: 1, pagination: false })
  if (found.docs[0]) {
    await payload.update({ collection: 'ad-creatives', id: found.docs[0].id, data })
    return String(found.docs[0].id)
  }
  const created = await payload.create({ collection: 'ad-creatives', data })
  return String(created.id)
}

async function slotTypeIds(payload: Payload): Promise<Map<string, string>> {
  const found = await payload.find({ collection: 'ad-slot-types', depth: 0, limit: 0, pagination: false })
  return new Map(found.docs.map((doc) => [doc.name, String(doc.id)]))
}

async function placementsByIndex(payload: Payload) {
  const found = await payload.find({
    collection: 'ad-placements',
    depth: 0,
    limit: 0,
    pagination: false,
    where: { slotIndex: { in: Object.values(TARGETS).flatMap((target) => (target.placement ? [target.placement] : [])) } },
  })
  return new Map(found.docs.map((doc) => [doc.slotIndex, doc]))
}

async function seedDemo(payload: Payload): Promise<void> {
  const slotIds = await slotTypeIds(payload)
  for (const spec of SPECS) {
    for (const name of spec.slotTypes) {
      if (!slotIds.has(name)) throw new Error(`Ad slot type "${name}" is missing. Start the app once so the ad slots are seeded.`)
    }
  }
  const placements = await placementsByIndex(payload)

  const creativeIds = new Map<Target, string[]>()
  for (const spec of SPECS) {
    const { key, ...ad } = spec
    const mediaId = await ensureMedia(payload, { key, seed: spec.seed, size: spec.size }, ad)
    const mobileId = spec.mobile ? await ensureMedia(payload, spec.mobile, ad) : undefined
    const id = await upsertCreative(payload, spec, slotIds, mediaId, mobileId)
    creativeIds.set(spec.target, [...(creativeIds.get(spec.target) ?? []), id])
  }

  const idsFor = (group: 'inread' | 'interstitial') =>
    (Object.keys(TARGETS) as Target[])
      .filter((target) => TARGETS[target].group === group)
      .flatMap((target) => creativeIds.get(target) ?? [])
  const settings = await payload.findGlobal({ slug: 'ad-settings', depth: 0 })
  await payload.updateGlobal({
    slug: 'ad-settings',
    data: {
      enabled: true,
      inread: { ...settings.inread, enabled: true, source: 'custom', creatives: idsFor('inread') },
      interstitial: { ...settings.interstitial, source: 'custom', creatives: idsFor('interstitial') },
    },
  })

  for (const [target, ids] of creativeIds) {
    const slotIndex = TARGETS[target].placement
    if (!slotIndex) continue
    const placement = placements.get(slotIndex)
    if (!placement) {
      console.warn(`No ad placement with slotIndex ${slotIndex}; skipped ${target}.`)
      continue
    }
    await payload.update({
      collection: 'ad-placements',
      id: placement.id,
      data: { enabled: true, slotType: String(placement.slotType), source: 'custom', creatives: ids },
    })
  }

  const mediaCount = SPECS.reduce((count, spec) => count + (spec.mobile ? 2 : 1), 0)
  console.log(`Demo ads: ${SPECS.length} custom ads, ${mediaCount} media files (created or already present).`)
  for (const [target, ids] of creativeIds) {
    const where = [TARGETS[target].placement && `placement ${TARGETS[target].placement}`, TARGETS[target].group && `ad-settings.${TARGETS[target].group}`]
    console.log(`  ${target}: ${ids.length} ads -> ${where.filter(Boolean).join(' and ')}`)
  }
}

async function removeDemo(payload: Payload): Promise<void> {
  const placements = await placementsByIndex(payload)
  for (const doc of placements.values()) {
    await payload.update({ collection: 'ad-placements', id: doc.id, data: { slotType: String(doc.slotType), source: 'google', creatives: [] } })
  }

  const settings = await payload.findGlobal({ slug: 'ad-settings', depth: 0 })
  const groups = {
    inread: { ...settings.inread, source: 'google' as const, creatives: [] },
    interstitial: { ...settings.interstitial, source: 'google' as const, creatives: [] },
  }
  await payload.updateGlobal({ slug: 'ad-settings', data: groups })

  const names = SPECS.map(creativeName)
  const creatives = await payload.find({ collection: 'ad-creatives', where: { name: { in: names } }, depth: 0, limit: 0, pagination: false })
  for (const doc of creatives.docs) await payload.delete({ collection: 'ad-creatives', id: doc.id })

  const keys = SPECS.flatMap((spec) => [`${MEDIA_PREFIX}${spec.key}`, ...(spec.mobile ? [`${MEDIA_PREFIX}${spec.mobile.key}`] : [])])
  const media = await payload.find({ collection: 'media', where: { alt: { in: keys } }, depth: 0, limit: 0, pagination: false })
  for (const doc of media.docs) await payload.delete({ collection: 'media', id: doc.id })

  console.log(`Removed ${creatives.docs.length} demo custom ads and ${media.docs.length} media files; placements and ad-settings back to Google.`)
}

// Top-level await: `payload run` exits as soon as the module has evaluated, so the work must finish inside it.
try {
  const payload = await getPayload({ config: await config })
  if (process.argv.includes('--remove')) await removeDemo(payload)
  else await seedDemo(payload)
} catch (error: unknown) {
  console.error(error)
  process.exitCode = 1
}

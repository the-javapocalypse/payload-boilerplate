import type { Payload } from 'payload'
import sharp from 'sharp'

import { IMAGE_MAX_BYTES, PAGE_MAX_BYTES } from './config'
import { extractImageUrls } from './html'
import type { Fetcher } from './safeFetch'

const MAX_PIXELS = 40_000_000
const IMAGE_FORMATS = new Set(['avif', 'gif', 'jpeg', 'jpg', 'png', 'webp'])
const MIME: Record<string, string> = { avif: 'image/avif', gif: 'image/gif', jpeg: 'image/jpeg', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }

/** `og:image` / `twitter:image` of an HTML page (absolute URL), or null. */
export function extractOgImage(html: string, pageUrl: string): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = /\s(?:property|name)\s*=\s*["']?(og:image(?::secure_url|:url)?|twitter:image(?::src)?)["']?/i.exec(tag)
    if (!key) continue
    const content = /\scontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag)
    const raw = (content?.[1] ?? content?.[2] ?? '').trim().replace(/&amp;/g, '&')
    if (!raw) continue
    try {
      const url = new URL(raw, pageUrl)
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.toString()
    } catch {
      // try the next tag
    }
  }
  return null
}

export type DownloadedImage = { buffer: Buffer; filename: string; mimetype: string; url: string }

/** Downloads one image through the SSRF guard and checks it really is an image of sane size. */
export async function downloadImage(url: string, fetcher: Fetcher): Promise<DownloadedImage> {
  const response = await fetcher(url, { contentTypes: /^(image\/|application\/octet-stream|binary\/octet-stream)/, maxBytes: IMAGE_MAX_BYTES })
  const meta = await sharp(response.body, { limitInputPixels: MAX_PIXELS, failOn: 'error' }).metadata()
  const format = meta.format ?? ''
  if (!IMAGE_FORMATS.has(format) || !meta.width || !meta.height) throw new Error('Not a supported image')
  if (meta.width * meta.height > MAX_PIXELS) throw new Error('Image is too large')
  const base = decodeURIComponent(new URL(response.url).pathname.split('/').pop() ?? '').replace(/\.[a-z0-9]+$/i, '')
  const safe = base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'image'
  const ext = format === 'jpeg' ? 'jpg' : format
  return { buffer: response.body, filename: `${safe}.${ext}`, mimetype: MIME[format] ?? 'application/octet-stream', url: response.url }
}

export type ImageSource = {
  /** Enclosure / media tags, in priority order. */
  candidates: string[]
  /** Item HTML (for the first `<img>`). */
  html: string
  itemLink: string | null
  mode: 'auto' | 'enclosure' | 'none'
}

/**
 * Ordered image URLs to try: enclosure/media candidates, then the first `<img>` of the content.
 * The og:image of the item page is looked up lazily by `findHeroImage` (it costs a request).
 */
export function imageCandidateOrder(source: ImageSource): string[] {
  if (source.mode === 'none') return []
  if (source.mode === 'enclosure') return [...source.candidates]
  const out = [...source.candidates]
  for (const url of extractImageUrls(source.html, source.itemLink)) if (!out.includes(url)) out.push(url)
  return out
}

/** Tries each candidate (then, in auto mode, the page's og:image) and returns the first usable image. */
export async function findHeroImage(source: ImageSource, fetcher: Fetcher): Promise<{ image: DownloadedImage | null; problems: string[] }> {
  const problems: string[] = []
  const tried = new Set<string>()
  const attempt = async (url: string): Promise<DownloadedImage | null> => {
    if (tried.has(url)) return null
    tried.add(url)
    try {
      return await downloadImage(url, fetcher)
    } catch (error) {
      problems.push(`${url}: ${error instanceof Error ? error.message : 'failed'}`)
      return null
    }
  }
  for (const url of imageCandidateOrder(source).slice(0, 5)) {
    const image = await attempt(url)
    if (image) return { image, problems }
  }
  if (source.mode === 'auto' && source.itemLink) {
    try {
      const page = await fetcher(source.itemLink, { contentTypes: /html|xml/, maxBytes: PAGE_MAX_BYTES })
      const og = extractOgImage(page.body.toString('utf8'), page.url)
      if (og) {
        const image = await attempt(og)
        if (image) return { image, problems }
      }
    } catch (error) {
      problems.push(`${source.itemLink}: ${error instanceof Error ? error.message : 'failed'}`)
    }
  }
  return { image: null, problems }
}

/** Stores the image in the media library (goes to S3 when the storage plugin is enabled). Returns the media id. */
export async function saveHeroImage(payload: Payload, image: DownloadedImage, title: string): Promise<string> {
  const host = (() => {
    try {
      return new URL(image.url).hostname
    } catch {
      return 'source'
    }
  })()
  const doc = await payload.create({
    collection: 'media',
    data: { alt: title.slice(0, 200) || 'Imported image', caption: `Image: ${host}` },
    file: { data: image.buffer, mimetype: image.mimetype, name: image.filename, size: image.buffer.length },
    overrideAccess: true,
  })
  return String(doc.id)
}

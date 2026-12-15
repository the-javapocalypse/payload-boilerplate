import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { seedAds } from '@/seedAds'
import type { AdCreative, AdSlotType, Media } from '@/payload-types'

import { getTestPayload, setupSeed } from '../helpers/payload'

const seed = setupSeed()

// 64x64, 1 s, VP8 WebM (about 800 bytes), generated with ffmpeg.
const WEBM = Buffer.from(
  'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAALuEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEyTbuMU6uEHFO7a1OsggLY7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjMuMS4xMDFXQYxMYXZmNjMuMS4xMDFEiYhAj0AAAAAAABZUrmvXrgEAAAAAAABO14EBc8WIeUWPV0ZRqS+cgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QF9eEA4JCwgUC6gUCagQJVsIRVuYEBVe6BAOwBAAAAAAAAAgAAElTDZ/pzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYzLjEuMTAxc3PVY8CLY8WIeUWPV0ZRqS9nyKBFo4dFTkNPREVSRIeTTGF2YzYzLjEuMTAxIGxpYnZweGfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDEuMDAwMDAwMDAwAB9DtnVBIeeBAKPEgQAAgNADAJ0BKkAAQAAARwiFhYiFhIgCAgJ1qgP4A/oCBxpGRgFwx0hLxAD+/W7z/+OZNzDE/45t//FhPA4oyP/xUQCjloEAZADRAQABEBAAGAAYWC/0AAiOgACjloEAyADRAQABEBAAGAAYWC/0AAiOgACjloEBLADRAQABEBAAGAAYWC/0AAiOgACjloEBkADRAQABEBAAGAAYWC/0AAiOgACjloEB9ADRAQABEBAAGAAYWC/0AAiOgACjloECWADRAQABEBAAGAAYWC/0AAiOgACjloECvADRAQABEBAUYABhYL/QACI6AACjloEDIADRAQABEBAAGAAYWC/0AAiOgACjloEDhADRAQABEBAAGAAYWC/0AAiOgAAcU7trkbuPs4EAt4r3gQHxggGx8IED',
  'base64',
)

/** Payload's top-level message only names the field; the validator's text is in error.data.errors. */
async function rejection(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    const e = error as { data?: { errors?: { message?: string }[] }; message?: string }
    return [e.message, ...(e.data?.errors ?? []).map((item) => item.message)].join(' | ')
  }
  return 'RESOLVED'
}
const expectRejected = async (promise: Promise<unknown>, pattern?: RegExp) => {
  const text = await rejection(promise)
  expect(text).not.toBe('RESOLVED')
  if (pattern) expect(text).toMatch(pattern)
}

const asUser = (user: unknown) => ({ overrideAccess: false as const, user: user as never })

describe('custom ads schema', () => {
  const created: { collection: 'ad-creatives' | 'ad-placements' | 'media' | 'pages'; id: string }[] = []
  let slotTypes: Record<string, AdSlotType>
  let image: Media
  let video: Media
  let posterImage: Media

  const track = <T extends { id: string }>(collection: (typeof created)[number]['collection'], doc: T) => {
    created.push({ collection, id: doc.id })
    return doc
  }

  async function uploadVideo(name: string, extra: Record<string, unknown> = {}) {
    const payload = await getTestPayload()
    return track(
      'media',
      await payload.create({
        collection: 'media',
        data: { alt: 'video', ...extra } as never,
        file: { data: WEBM, mimetype: 'video/webm', name, size: WEBM.length },
      }),
    ) as Media
  }

  async function creative(extra: Record<string, unknown> = {}): Promise<AdCreative> {
    const payload = await getTestPayload()
    return track(
      'ad-creatives',
      await payload.create({
        collection: 'ad-creatives',
        data: {
          name: seed.unique('creative'),
          media: image.id,
          clickUrl: 'https://advertiser.example/landing',
          slotTypes: [slotTypes.banner300x250.id],
          ...extra,
        } as never,
      }),
    ) as AdCreative
  }

  const placementData = (extra: Record<string, unknown> = {}) => ({
    title: seed.unique('Custom placement'),
    slotType: slotTypes.banner300x250.id,
    slotIndex: seed.unique('cp'),
    region: 'sidebar' as const,
    ...extra,
  })

  beforeAll(async () => {
    const payload = await getTestPayload()
    await seedAds(payload)
    const all = (await payload.find({ collection: 'ad-slot-types', limit: 0, pagination: false })).docs
    slotTypes = Object.fromEntries(all.map((type) => [type.name, type]))
    image = await seed.media()
    posterImage = await seed.media()
    video = await uploadVideo(`${seed.unique('clip')}.webm`)
  })

  afterAll(async () => {
    const payload = await getTestPayload()
    await payload.updateGlobal({
      slug: 'ad-settings',
      data: { inread: { source: 'google', creatives: [] }, interstitial: { source: 'google', creatives: [] } },
    })
    for (const { collection, id } of created.reverse()) {
      await payload.delete({ collection, id, trash: false } as never).catch(() => undefined)
    }
  })

  describe('media', () => {
    it('accepts a video upload and skips image sizes for it', async () => {
      expect(video.mimeType).toBe('video/webm')
      expect(video.url).toBeTruthy()
      expect(video.sizes?.thumbnail?.url ?? null).toBeNull()
    })

    it('still requires alt text on a video', async () => {
      const payload = await getTestPayload()
      await expect(
        payload.create({ collection: 'media', data: {} as never, file: { data: WEBM, mimetype: 'video/webm', name: 'noalt.webm', size: WEBM.length } }),
      ).rejects.toThrow()
    })

    it('rejects other file types', async () => {
      const payload = await getTestPayload()
      const data = Buffer.from('%PDF-1.4 test')
      await expect(
        payload.create({ collection: 'media', data: { alt: 'doc' }, file: { data, mimetype: 'application/pdf', name: 'doc.pdf', size: data.length } }),
      ).rejects.toThrow()
    })

    it('is configured for images, mp4 and webm up to 50 MB', async () => {
      const config = (await import('@/payload.config')).default
      const resolved = await config
      const media = resolved.collections.find((c) => c.slug === 'media')
      expect((media?.upload as { mimeTypes?: string[] }).mimeTypes).toEqual(['image/*', 'video/mp4', 'video/webm'])
      expect(resolved.upload?.limits?.fileSize).toBe(50 * 1024 * 1024)
    })

    describe('response caching', () => {
      const fetchFile = async (headers: Record<string, string> = {}) => {
        const { REST_GET } = await import('@payloadcms/next/routes')
        const config = (await import('@/payload.config')).default
        const { makeRequest } = await import('../helpers/routes')
        return REST_GET(config)(makeRequest(`/api/media/file/${video.filename}`, { headers }), {
          params: Promise.resolve({ slug: ['media', 'file', String(video.filename)] }),
        })
      }

      it('sets Cache-Control on the file route for full responses and byte ranges, not on a 416', async () => {
        const full = await fetchFile()
        expect(full.status).toBe(200)
        expect(full.headers.get('cache-control')).toBe('public, max-age=86400, stale-while-revalidate=604800')
        const range = await fetchFile({ range: 'bytes=0-9' })
        expect(range.status).toBe(206)
        expect(range.headers.get('content-range')).toMatch(/^bytes 0-9\//)
        expect(range.headers.get('cache-control')).toBe('public, max-age=86400, stale-while-revalidate=604800')
        expect((await range.arrayBuffer()).byteLength).toBe(10)
        const unsatisfiable = await fetchFile({ range: 'bytes=99999999-' })
        expect(unsatisfiable.status).toBe(416)
        expect(unsatisfiable.headers.get('cache-control')).toBeNull()
      })

      it('is wired on the media collection', async () => {
        const resolved = await (await import('@/payload.config')).default
        const media = resolved.collections.find((c) => c.slug === 'media')
        expect(typeof (media?.upload as { modifyResponseHeaders?: unknown }).modifyResponseHeaders).toBe('function')
      })
    })

    it('keeps video out of image helpers', async () => {
      const { mediaImage, mediaSrcSet } = await import('@/utilities/mediaSize')
      expect(mediaImage(video)).toBeNull()
      expect(mediaSrcSet(video)).toBeNull()
      expect(mediaImage(image)?.url).toBeTruthy()
    })

    it('rejects a video where an image is required (hero, avatar, logo)', async () => {
      const payload = await getTestPayload()
      await expect(
        payload.create({
          collection: 'pages',
          data: { title: seed.unique('Video hero'), slug: seed.unique('video-hero'), hero: video.id, _status: 'published' } as never,
        }),
      ).rejects.toThrow()
    })
  })

  describe('ad creatives', () => {
    it('creates an image creative with defaults', async () => {
      const doc = await creative()
      expect(doc.enabled).toBe(true)
      expect(doc.openInNewTab).toBe(true)
      expect(doc.label).toBe('Advertisement')
      expect(doc.weight).toBe(1)
    })

    it('creates a video creative with a poster, and rejects one without', async () => {
      const payload = await getTestPayload()
      await expectRejected(payload.create({
          collection: 'ad-creatives',
          data: { name: 'No poster', media: video.id, clickUrl: 'https://a.example', slotTypes: [slotTypes.banner300x250.id] },
        }), /poster/i)
      const doc = await creative({ media: video.id, poster: posterImage.id })
      expect(doc.id).toBeTruthy()
    })

    it('requires a poster when only the mobile file is a video', async () => {
      const payload = await getTestPayload()
      await expectRejected(payload.create({
          collection: 'ad-creatives',
          data: { name: 'Mobile video', media: image.id, mobileMedia: video.id, clickUrl: 'https://a.example', slotTypes: [slotTypes.banner300x250.id] },
        }), /poster/i)
    })

    it('rejects a video as the poster', async () => {
      const payload = await getTestPayload()
      await expectRejected(payload.create({
          collection: 'ad-creatives',
          data: { name: 'Video poster', media: video.id, poster: video.id, clickUrl: 'https://a.example', slotTypes: [slotTypes.banner300x250.id] },
        }), /poster/i)
    })

    it.each([
      'javascript:alert(1)',
      'ftp://example.com/x',
      'example.com',
      '/relative',
      'data:text/html,hi',
      '',
      'https:evil.com',
      'https:///evil.com',
      'http:/evil.com',
      'https://',
      'https:\\\\evil.com',
    ])(
      'rejects the link %j',
      async (clickUrl) => {
        const payload = await getTestPayload()
        await expect(
          payload.create({
            collection: 'ad-creatives',
            data: { name: 'Bad link', media: image.id, clickUrl, slotTypes: [slotTypes.banner300x250.id] },
          }),
        ).rejects.toThrow()
      },
    )

    it('accepts http and https links', async () => {
      await expect(creative({ clickUrl: 'http://advertiser.example/a?b=1' })).resolves.toBeTruthy()
      await expect(creative({ clickUrl: 'HTTPS://advertiser.example' })).resolves.toBeTruthy()
    })

    it('accepts only JPEG, PNG, WebP, GIF and AVIF images (not SVG) and MP4/WebM videos', async () => {
      const payload = await getTestPayload()
      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>')
      const vector = track(
        'media',
        await payload.create({ collection: 'media', data: { alt: 'vector' }, file: { data: svg, mimetype: 'image/svg+xml', name: `${seed.unique('v')}.svg`, size: svg.length } }),
      ) as Media
      expect(vector.mimeType).toBe('image/svg+xml')
      await expectRejected(payload.create({ collection: 'ad-creatives', data: { name: 'Svg', media: vector.id, clickUrl: 'https://a.example', slotTypes: [slotTypes.banner300x250.id] } }), /JPEG|WebP|MP4/i)
      await expectRejected(payload.create({ collection: 'ad-creatives', data: { name: 'Svg mobile', media: image.id, mobileMedia: vector.id, clickUrl: 'https://a.example', slotTypes: [slotTypes.banner300x250.id] } }), /JPEG|WebP|MP4/i)
      await expectRejected(payload.create({ collection: 'ad-creatives', data: { name: 'Svg poster', media: video.id, poster: vector.id, clickUrl: 'https://a.example', slotTypes: [slotTypes.banner300x250.id] } }), /poster/i)
      const { adImageOnly, adImageOrVideo } = await import('@/utilities/mediaFilters')
      expect(JSON.stringify(adImageOrVideo())).not.toContain('svg')
      expect(JSON.stringify(adImageOrVideo())).toContain('video/webm')
      expect(JSON.stringify(adImageOnly())).not.toContain('video')
    })

    it('requires the end to be after the start', async () => {
      const payload = await getTestPayload()
      const base = { name: 'Dates', media: image.id, clickUrl: 'https://a.example', slotTypes: [slotTypes.banner300x250.id] }
      await expectRejected(payload.create({ collection: 'ad-creatives', data: { ...base, startAt: '2030-01-02T00:00:00.000Z', endAt: '2030-01-01T00:00:00.000Z' } }), /end/i)
      await expectRejected(payload.create({ collection: 'ad-creatives', data: { ...base, startAt: '2030-01-01T00:00:00.000Z', endAt: '2030-01-01T00:00:00.000Z' } }), /end/i)
      await expect(
        creative({ startAt: '2030-01-01T00:00:00.000Z', endAt: '2030-01-02T00:00:00.000Z' }),
      ).resolves.toBeTruthy()
      await expect(creative({ endAt: '2030-01-02T00:00:00.000Z' })).resolves.toBeTruthy()
    })

    it.each([0, 101, -3])('rejects weight %d', async (weight) => {
      const payload = await getTestPayload()
      await expect(
        payload.create({
          collection: 'ad-creatives',
          data: { name: 'Weight', media: image.id, clickUrl: 'https://a.example', slotTypes: [slotTypes.banner300x250.id], weight },
        }),
      ).rejects.toThrow()
    })

    it.each([1, 100])('accepts weight %d', async (weight) => {
      await expect(creative({ weight })).resolves.toBeTruthy()
    })

    it('requires at least one slot type, a link and media', async () => {
      const payload = await getTestPayload()
      await expect(
        payload.create({ collection: 'ad-creatives', data: { name: 'x', media: image.id, clickUrl: 'https://a.example', slotTypes: [] } }),
      ).rejects.toThrow()
      await expect(
        payload.create({ collection: 'ad-creatives', data: { name: 'x', clickUrl: 'https://a.example', slotTypes: [slotTypes.banner300x250.id] } as never }),
      ).rejects.toThrow()
    })

    it('is readable by administrators and editors only, writable by administrators only', async () => {
      const payload = await getTestPayload()
      const admin = await seed.loginAs('administrator')
      const editor = await seed.loginAs('editor')
      const author = await seed.loginAs('author')
      const doc = await creative()
      await expect(payload.findByID({ collection: 'ad-creatives', id: doc.id, overrideAccess: false })).rejects.toThrow()
      await expect(payload.findByID({ collection: 'ad-creatives', id: doc.id, ...asUser(author) })).rejects.toThrow()
      await expect(payload.findByID({ collection: 'ad-creatives', id: doc.id, ...asUser(editor) })).resolves.toBeTruthy()
      const data = { name: 'By editor', media: image.id, clickUrl: 'https://a.example', slotTypes: [slotTypes.banner300x250.id] }
      for (const user of [editor, author]) {
        await expect(payload.create({ collection: 'ad-creatives', data, ...asUser(user) })).rejects.toThrow()
        await expect(
          payload.update({ collection: 'ad-creatives', id: doc.id, data: { name: 'Hacked' }, ...asUser(user) }),
        ).rejects.toThrow()
        await expect(payload.delete({ collection: 'ad-creatives', id: doc.id, ...asUser(user) })).rejects.toThrow()
      }
      const made = track('ad-creatives', await payload.create({ collection: 'ad-creatives', data, ...asUser(admin) }))
      expect(made.id).toBeTruthy()
    })
  })

  describe('ad placements', () => {
    it('defaults existing and new placements to google', async () => {
      const payload = await getTestPayload()
      const seeded = (await payload.find({ collection: 'ad-placements', limit: 0, pagination: false })).docs
      expect(seeded.length).toBeGreaterThan(0)
      for (const placement of seeded) expect(placement.source ?? 'google').toBe('google')
      const fresh = track('ad-placements', await payload.create({ collection: 'ad-placements', data: placementData() }))
      expect(fresh.source).toBe('google')
    })

    it('accepts a custom placement with a creative that fits its slot type', async () => {
      const payload = await getTestPayload()
      const fits = await creative()
      const doc = track(
        'ad-placements',
        await payload.create({
          collection: 'ad-placements',
          data: placementData({ source: 'custom', creatives: [fits.id] }),
        }),
      )
      expect(doc.source).toBe('custom')
      expect((doc.creatives ?? []).map((c) => (typeof c === 'string' ? c : c.id))).toEqual([fits.id])
    })

    it('rejects a custom placement with no creatives', async () => {
      const payload = await getTestPayload()
      await expect(
        payload.create({ collection: 'ad-placements', data: placementData({ source: 'custom', creatives: [] }) }),
      ).rejects.toThrow()
      await expect(
        payload.create({ collection: 'ad-placements', data: placementData({ source: 'custom' }) }),
      ).rejects.toThrow()
    })

    it('rejects a custom placement whose creative does not fit the slot type', async () => {
      const payload = await getTestPayload()
      const wrong = await creative({ slotTypes: [slotTypes.banner728x90.id] })
      await expectRejected(payload.create({ collection: 'ad-placements', data: placementData({ source: 'custom', creatives: [wrong.id] }) }), /not made for this position/)
      const fits = await creative()
      await expectRejected(payload.create({ collection: 'ad-placements', data: placementData({ source: 'custom', creatives: [fits.id, wrong.id] }) }), /not made for this position/)
    })

    it('accepts a creative that fits several slot types', async () => {
      const payload = await getTestPayload()
      const both = await creative({ slotTypes: [slotTypes.banner728x90.id, slotTypes.banner300x250.id] })
      await expect(
        payload.create({ collection: 'ad-placements', data: placementData({ source: 'custom', creatives: [both.id] }) }).then((doc) => track('ad-placements', doc)),
      ).resolves.toBeTruthy()
    })

    it('rechecks fit when the slot type of an existing custom placement changes', async () => {
      const payload = await getTestPayload()
      const fits = await creative()
      const doc = track(
        'ad-placements',
        await payload.create({ collection: 'ad-placements', data: placementData({ source: 'custom', creatives: [fits.id] }) }),
      )
      await expectRejected(payload.update({ collection: 'ad-placements', id: doc.id, data: { slotType: slotTypes.banner728x90.id } }), /not made for this position/)
    })

    it('ignores creatives while the source is google', async () => {
      const payload = await getTestPayload()
      const wrong = await creative({ slotTypes: [slotTypes.banner728x90.id] })
      await expect(
        payload
          .create({ collection: 'ad-placements', data: placementData({ source: 'google', creatives: [wrong.id] }) })
          .then((doc) => track('ad-placements', doc)),
      ).resolves.toBeTruthy()
    })

    it('rejects custom ads in the skin region, accepts google', async () => {
      const payload = await getTestPayload()
      const skinType = slotTypes.banner2x2
      const skinCreative = await creative({ slotTypes: [skinType.id] })
      await expectRejected(payload.create({
          collection: 'ad-placements',
          data: placementData({ slotType: skinType.id, region: 'skin', source: 'custom', creatives: [skinCreative.id] }),
        }), /skin/i)
      await expect(
        payload
          .create({ collection: 'ad-placements', data: placementData({ slotType: skinType.id, region: 'skin', source: 'google' }) })
          .then((doc) => track('ad-placements', doc)),
      ).resolves.toBeTruthy()
    })

    it('does not let an editor create a custom placement', async () => {
      const payload = await getTestPayload()
      const editor = await seed.loginAs('editor')
      const fits = await creative()
      await expect(
        payload.create({
          collection: 'ad-placements',
          data: placementData({ source: 'custom', creatives: [fits.id] }),
          ...asUser(editor),
        }),
      ).rejects.toThrow()
    })

    it('limits the admin picker to creatives that fit the slot type', async () => {
      const payload = await getTestPayload()
      const config = await (await import('@/payload.config')).default
      const collection = config.collections.find((c) => c.slug === 'ad-placements')
      const field = collection?.fields.find((f) => 'name' in f && f.name === 'creatives') as {
        filterOptions: (args: unknown) => Promise<{ slotTypes: { in: string[] } } | false>
      }
      const req = { payload } as never
      expect(await field.filterOptions({ req, siblingData: { slotType: slotTypes.banner300x250.id } })).toEqual({
        slotTypes: { in: [slotTypes.banner300x250.id] },
      })
      expect(await field.filterOptions({ req, siblingData: {} })).toBe(false)
    })
  })

  describe('ad slot block', () => {
    const page = (blocks: unknown[]) => ({
      title: seed.unique('Block page'),
      slug: seed.unique('block-page'),
      _status: 'published' as const,
      layout: blocks,
    })

    it('defaults to google and accepts a fitting custom creative', async () => {
      const payload = await getTestPayload()
      const fits = await creative()
      const doc = track(
        'pages',
        await payload.create({
          collection: 'pages',
          data: page([
            { blockType: 'adSlot', slotType: slotTypes.banner300x250.id },
            { blockType: 'adSlot', slotType: slotTypes.banner300x250.id, source: 'custom', creatives: [fits.id] },
          ]) as never,
        }),
      )
      const blocks = doc.layout as unknown as { source?: string }[]
      expect(blocks[0].source).toBe('google')
      expect(blocks[1].source).toBe('custom')
    })

    it('rejects a custom block with a non-fitting or missing creative', async () => {
      const payload = await getTestPayload()
      const wrong = await creative({ slotTypes: [slotTypes.banner728x90.id] })
      await expect(
        payload.create({
          collection: 'pages',
          data: page([{ blockType: 'adSlot', slotType: slotTypes.banner300x250.id, source: 'custom', creatives: [wrong.id] }]) as never,
        }),
      ).rejects.toThrow()
      await expect(
        payload.create({
          collection: 'pages',
          data: page([{ blockType: 'adSlot', slotType: slotTypes.banner300x250.id, source: 'custom' }]) as never,
        }),
      ).rejects.toThrow()
    })
  })

  describe('ad settings', () => {
    it('defaults in-article and interstitial to google', async () => {
      const payload = await getTestPayload()
      const settings = await payload.findGlobal({ slug: 'ad-settings' })
      expect(settings.inread?.source ?? 'google').toBe('google')
      expect(settings.interstitial?.source ?? 'google').toBe('google')
    })

    it('accepts in-article creatives that fit an inread slot type and rejects others', async () => {
      const payload = await getTestPayload()
      const inread = await creative({ slotTypes: [slotTypes.inread1.id] })
      const banner = await creative()
      await expect(
        payload.updateGlobal({ slug: 'ad-settings', data: { inread: { source: 'custom', creatives: [inread.id] } } }),
      ).resolves.toBeTruthy()
      await expectRejected(payload.updateGlobal({ slug: 'ad-settings', data: { inread: { source: 'custom', creatives: [banner.id] } } }), /not made for this position/)
      await expect(
        payload.updateGlobal({ slug: 'ad-settings', data: { inread: { source: 'custom', creatives: [] } } }),
      ).rejects.toThrow()
      await payload.updateGlobal({ slug: 'ad-settings', data: { inread: { source: 'google', creatives: [] } } })
    })

    it('accepts interstitial creatives that fit an interstitial slot type and rejects others', async () => {
      const payload = await getTestPayload()
      const wide = await creative({ slotTypes: [slotTypes.banner750x450.id] })
      const banner = await creative()
      await expect(
        payload.updateGlobal({ slug: 'ad-settings', data: { interstitial: { source: 'custom', creatives: [wide.id] } } }),
      ).resolves.toBeTruthy()
      await expectRejected(payload.updateGlobal({ slug: 'ad-settings', data: { interstitial: { source: 'custom', creatives: [banner.id] } } }), /not made for this position/)
      await payload.updateGlobal({ slug: 'ad-settings', data: { interstitial: { source: 'google', creatives: [] } } })
    })

    it('keeps the in-article and interstitial positions admin-only', async () => {
      const payload = await getTestPayload()
      const editor = await seed.loginAs('editor')
      await expect(
        payload.updateGlobal({ slug: 'ad-settings', data: { inread: { source: 'custom' } }, ...asUser(editor) }),
      ).rejects.toThrow()
    })
  })
})

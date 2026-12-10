import { readFile } from 'node:fs/promises'
import path from 'node:path'

import type { Payload } from 'payload'

import { catalogPresets, classicPresets, type PresetBlock } from './presetCatalog'

type PatternSeed = {
  alt: string
  blocks: PresetBlock[]
  filename: string
  /** Produces the preview PNG; only called when the preview is not in the media library yet. */
  image: () => Promise<Buffer>
  name: string
}

/** Static preview PNGs for every preset, built by `npm run presets:previews`. */
export const PRESET_PREVIEW_DIR = path.join(process.cwd(), 'public', 'presets')

const patterns: PatternSeed[] = [...classicPresets, ...catalogPresets].map((preset) => ({
  alt: `Preset preview: ${preset.name}`,
  blocks: [preset.block],
  filename: `preset-${preset.slug}.png`,
  image: () => readFile(path.join(PRESET_PREVIEW_DIR, `${preset.slug}.png`)),
  name: preset.name,
}))

async function previewId(payload: Payload, pattern: PatternSeed): Promise<number> {
  const existing = await payload.find({
    collection: 'media',
    depth: 0,
    limit: 1,
    where: { filename: { equals: pattern.filename } },
  })
  const found = existing.docs[0]
  if (found && typeof found.id === 'number') return found.id

  const png = await pattern.image()
  const created = await payload.create({
    collection: 'media',
    data: { alt: pattern.alt },
    file: {
      data: png,
      mimetype: 'image/png',
      name: pattern.filename,
      size: png.length,
    },
  })

  if (typeof created.id !== 'number') {
    throw new Error(`Preview image for ${pattern.name} did not receive a numeric id`)
  }

  return created.id
}

/** Names of every seeded preset, in picker order. */
export const presetNames = patterns.map((pattern) => pattern.name)

export async function seedPatterns(payload: Payload): Promise<void> {
  for (const pattern of patterns) {
    const existing = await payload.find({
      collection: 'presets',
      depth: 0,
      limit: 1,
      where: { name: { equals: pattern.name } },
    })
    if (existing.docs[0]) continue

    const preview = await previewId(payload, pattern)
    await payload.create({
      collection: 'presets',
      data: {
        name: pattern.name,
        preview,
        presetBlock: pattern.blocks,
      },
    })
  }
}

const SYNCED_PATTERN_TITLE = 'Newsletter sign-up CTA'

/** One demo synced pattern, created only when no pattern with this title exists. */
export async function seedSyncedPatterns(payload: Payload): Promise<void> {
  const existing = await payload.find({
    collection: 'reusable-blocks',
    depth: 0,
    draft: true,
    limit: 1,
    where: { title: { equals: SYNCED_PATTERN_TITLE } },
  })
  if (existing.docs[0]) return

  await payload.create({
    collection: 'reusable-blocks',
    data: {
      _status: 'published',
      layout: [
        {
          blockType: 'callToAction',
          buttonText: 'Subscribe',
          buttonUrl: '/contact',
          heading: 'Get the next note in your inbox',
          paragraph: 'One short email when a new post goes up. No spam, unsubscribe any time.',
        },
      ],
      title: SYNCED_PATTERN_TITLE,
    },
  })
}

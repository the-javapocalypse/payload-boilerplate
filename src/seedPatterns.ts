import sharp from 'sharp'
import type { Payload } from 'payload'

import type { Preset } from './payload-types'

type PresetBlock = Preset['presetBlock'][number]

type PatternSeed = {
  alt: string
  block: PresetBlock
  filename: string
  name: string
  svg: string
}

function frame(body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640" viewBox="0 0 960 640">
  <rect width="960" height="640" fill="#f4f1ea"/>
  <rect x="48" y="48" width="864" height="544" fill="#fff" stroke="#1c1c1c" stroke-width="3"/>
  ${body}
</svg>`
}

const patterns: PatternSeed[] = [
  {
    name: 'Intro area with heading and image',
    alt: 'Pattern preview: Intro area with heading and image',
    filename: 'pattern-intro.png',
    block: {
      blockType: 'intro',
      heading: 'Out of office, still at work',
      standfirst: 'A short standfirst sits beside the picture, the way a magazine intro opens a piece.',
    },
    svg: frame(`
      <rect x="96" y="160" width="420" height="28" fill="#1c1c1c"/>
      <rect x="96" y="208" width="360" height="28" fill="#1c1c1c"/>
      <rect x="96" y="270" width="380" height="14" fill="#c8c2b6"/>
      <rect x="96" y="298" width="320" height="14" fill="#c8c2b6"/>
      <rect x="560" y="120" width="280" height="400" fill="#e7e1d6" stroke="#1c1c1c" stroke-width="3"/>
    `),
  },
  {
    name: 'Cover image with bold heading and button',
    alt: 'Pattern preview: Cover image with bold heading and button',
    filename: 'pattern-cover.png',
    block: {
      blockType: 'coverBanner',
      heading: 'Close the laptop. Keep the byline.',
      buttonText: 'Read the notes',
      buttonUrl: '/',
    },
    svg: frame(`
      <rect x="72" y="80" width="816" height="480" fill="#1c1c1c"/>
      <rect x="120" y="300" width="460" height="32" fill="#f4f1ea"/>
      <rect x="120" y="352" width="340" height="32" fill="#f4f1ea"/>
      <rect x="120" y="430" width="180" height="48" fill="none" stroke="#f4f1ea" stroke-width="3"/>
    `),
  },
  {
    name: 'Offset bold paragraph text',
    alt: 'Pattern preview: Offset bold paragraph text',
    filename: 'pattern-offset.png',
    block: {
      blockType: 'pullQuote',
      quote:
        'The standup moved to the kitchen table, and the commute became a walk to the bakery.',
      attribution: 'Field notes',
    },
    svg: frame(`
      <rect x="220" y="180" width="560" height="28" fill="#1c1c1c"/>
      <rect x="220" y="228" width="520" height="28" fill="#1c1c1c"/>
      <rect x="220" y="276" width="440" height="28" fill="#1c1c1c"/>
      <rect x="220" y="350" width="180" height="14" fill="#c8c2b6"/>
    `),
  },
  {
    name: 'Two-column text',
    alt: 'Pattern preview: Two-column text',
    filename: 'pattern-columns.png',
    block: {
      blockType: 'twoColumns',
      left: 'The morning is for the work that needs a quiet room and one closed door.',
      right: 'The afternoon is for the walk, the cafe, and the call that could have been a note.',
    },
    svg: frame(`
      <rect x="96" y="140" width="340" height="16" fill="#1c1c1c"/>
      <rect x="96" y="176" width="340" height="14" fill="#c8c2b6"/>
      <rect x="96" y="204" width="300" height="14" fill="#c8c2b6"/>
      <rect x="96" y="232" width="340" height="14" fill="#c8c2b6"/>
      <rect x="96" y="260" width="260" height="14" fill="#c8c2b6"/>
      <rect x="524" y="140" width="340" height="16" fill="#1c1c1c"/>
      <rect x="524" y="176" width="340" height="14" fill="#c8c2b6"/>
      <rect x="524" y="204" width="300" height="14" fill="#c8c2b6"/>
      <rect x="524" y="232" width="340" height="14" fill="#c8c2b6"/>
      <rect x="524" y="260" width="280" height="14" fill="#c8c2b6"/>
    `),
  },
  {
    name: 'Heading, paragraph, and button with two images',
    alt: 'Pattern preview: Heading, paragraph, and button with two images',
    filename: 'pattern-gallery.png',
    block: {
      blockType: 'gallery',
      heading: 'Two frames from the same afternoon',
      paragraph: 'A heading, a short paragraph, a button, and a pair of pictures.',
      buttonText: 'Read the cafe guide',
      buttonUrl: '/posts/three-cafes-that-will-let-you-stay',
      images: [{ caption: 'The window seat' }, { caption: 'After the lunch crowd' }],
    },
    svg: frame(`
      <rect x="96" y="88" width="420" height="24" fill="#1c1c1c"/>
      <rect x="96" y="128" width="520" height="14" fill="#c8c2b6"/>
      <rect x="96" y="164" width="150" height="36" fill="none" stroke="#1c1c1c" stroke-width="3"/>
      <rect x="96" y="240" width="360" height="260" fill="#e7e1d6" stroke="#1c1c1c" stroke-width="3"/>
      <rect x="488" y="240" width="360" height="260" fill="#e7e1d6" stroke="#1c1c1c" stroke-width="3"/>
    `),
  },
  {
    name: 'Call to action with heading, paragraph, and button',
    alt: 'Pattern preview: Call to action with heading, paragraph, and button',
    filename: 'pattern-cta.png',
    block: {
      blockType: 'callToAction',
      heading: 'Take the work somewhere else',
      paragraph: 'A closing note with one clear next step.',
      buttonText: 'Back to the notes',
      buttonUrl: '/',
    },
    svg: frame(`
      <rect x="220" y="180" width="520" height="28" fill="#1c1c1c"/>
      <rect x="300" y="236" width="360" height="14" fill="#c8c2b6"/>
      <rect x="390" y="300" width="180" height="48" fill="none" stroke="#1c1c1c" stroke-width="3"/>
    `),
  },
]

async function previewId(payload: Payload, pattern: PatternSeed): Promise<number> {
  const existing = await payload.find({
    collection: 'media',
    depth: 0,
    limit: 1,
    where: { filename: { equals: pattern.filename } },
  })
  const found = existing.docs[0]
  if (found && typeof found.id === 'number') return found.id

  const png = await sharp(Buffer.from(pattern.svg)).png().toBuffer()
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
        presetBlock: [pattern.block],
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

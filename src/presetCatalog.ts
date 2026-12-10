import type { Preset } from './payload-types'

export type PresetBlock = Preset['presetBlock'][number]

/**
 * A designed preset: one block plus a hand-built preview thumbnail at
 * `public/presets/<slug>.png` (rebuild with `npm run presets:previews`).
 * The presets plugin stores exactly one block per preset (`maxRows: 1`) and its picker only
 * reads the first, so a preset is always a single block. Copy only; no media (editors add their
 * own images). Names are unique and prefixed by kind so the picker is scannable.
 */
export type CatalogPreset = {
  block: PresetBlock
  name: string
  slug: string
}

const cover = (heading: string, buttonText: string, buttonUrl: string): PresetBlock => ({
  blockType: 'coverBanner',
  buttonText,
  buttonUrl,
  heading,
})

const gallery = (
  heading: string,
  paragraph: string,
  buttonText: string,
  captions: string[],
): PresetBlock => ({
  blockType: 'gallery',
  buttonText,
  buttonUrl: '/',
  heading,
  images: captions.map((caption) => ({ caption })),
  paragraph,
})

/** The original six presets. Names and copy are kept as they are (editors may rely on them). */
export const classicPresets: CatalogPreset[] = [
  {
    name: 'Intro area with heading and image',
    slug: 'classic-intro',
    block: {
      blockType: 'intro',
      heading: 'Out of office, still at work',
      standfirst: 'A short standfirst sits beside the picture, the way a magazine intro opens a piece.',
    },
  },
  {
    name: 'Cover image with bold heading and button',
    slug: 'classic-cover',
    block: {
      blockType: 'coverBanner',
      heading: 'Close the laptop. Keep the byline.',
      buttonText: 'Read the notes',
      buttonUrl: '/',
    },
  },
  {
    name: 'Offset bold paragraph text',
    slug: 'classic-offset-quote',
    block: {
      blockType: 'pullQuote',
      quote: 'The standup moved to the kitchen table, and the commute became a walk to the bakery.',
      attribution: 'Field notes',
    },
  },
  {
    name: 'Two-column text',
    slug: 'classic-two-columns',
    block: {
      blockType: 'twoColumns',
      left: 'The morning is for the work that needs a quiet room and one closed door.',
      right: 'The afternoon is for the walk, the cafe, and the call that could have been a note.',
    },
  },
  {
    name: 'Heading, paragraph, and button with two images',
    slug: 'classic-gallery',
    block: {
      blockType: 'gallery',
      heading: 'Two frames from the same afternoon',
      paragraph: 'A heading, a short paragraph, a button, and a pair of pictures.',
      buttonText: 'Read the cafe guide',
      buttonUrl: '/posts/three-cafes-that-will-let-you-stay',
      images: [{ caption: 'The window seat' }, { caption: 'After the lunch crowd' }],
    },
  },
  {
    name: 'Call to action with heading, paragraph, and button',
    slug: 'classic-cta',
    block: {
      blockType: 'callToAction',
      heading: 'Take the work somewhere else',
      paragraph: 'A closing note with one clear next step.',
      buttonText: 'Back to the notes',
      buttonUrl: '/',
    },
  },
]

export const catalogPresets: CatalogPreset[] = [
  {
    name: 'Hero: Cinematic cover',
    slug: 'hero-cinematic-cover',
    block: cover('Slow mornings above the Red Sea.', 'Reserve your stay', '/contact'),
  },
  {
    name: 'Hero: The house on the headland',
    slug: 'hero-house-on-the-headland',
    block: cover('The house on the headland.', 'Discover the house', '/'),
  },
  {
    name: 'Destination: Kyoto in the rain',
    slug: 'destination-kyoto-in-the-rain',
    block: cover('Next: Kyoto, in the rain.', 'Read the journal', '/'),
  },
  {
    name: 'Story: Editorial introduction',
    slug: 'story-editorial-introduction',
    block: {
      blockType: 'intro',
      heading: 'Where the desert meets the sea',
      standfirst:
        'Light arrives early and lingers late. Spend a few days with us and you will understand why we built so little, and left the rest to the horizon.',
    },
  },
  {
    name: 'Story: Made by hand',
    slug: 'story-made-by-hand',
    block: {
      blockType: 'intro',
      heading: 'Made by hand, made to last',
      standfirst:
        'Limewashed walls, woven linen, furniture shaped from a single plank. We commission slowly, so every room feels inherited rather than designed.',
    },
  },
  {
    name: 'Story: A quieter way to arrive',
    slug: 'story-quieter-way-to-arrive',
    block: {
      blockType: 'intro',
      heading: 'A quieter way to arrive',
      standfirst:
        'A handful of rooms, one long terrace and a kitchen that cooks to the tide. Everything is arranged so that nothing needs to be asked for twice.',
    },
  },
  {
    name: 'Story: Two voices',
    slug: 'story-two-voices',
    block: {
      blockType: 'twoColumns',
      left: 'The mornings belong to the sea: coffee on the terrace, a swim before anyone else is awake, a long table set for a late breakfast.',
      right: 'The evenings belong to the table: slow fire, local wine, and a menu written that afternoon around whatever came in.',
    },
  },
  {
    name: 'Gallery: The Collection, a pair',
    slug: 'gallery-collection-pair',
    block: gallery(
      'The Collection',
      'Two residences, each with its own light, its own quiet and a private terrace.',
      'View the residences',
      ['The Garden Suite, at first light', 'The Terrace Villa, after dusk'],
    ),
  },
  {
    name: 'Gallery: The Collection, three frames',
    slug: 'gallery-collection-trio',
    block: gallery(
      'Rooms for every hour',
      'From first light to the last candle, the day is designed to be lingered over.',
      'Explore the rooms',
      ['Morning, the terrace', 'Midday, the courtyard pool', 'Evening, the long table'],
    ),
  },
  {
    name: 'Gallery: Four rooms, four moods',
    slug: 'gallery-four-moods',
    block: gallery(
      'Four rooms, four moods',
      'Linen and limestone, brass and shadow: each room keeps its own temperament.',
      'See availability',
      ['Dawn', 'Noon', 'Dusk', 'Midnight'],
    ),
  },
  {
    name: 'CTA: Private membership',
    slug: 'cta-private-membership',
    block: {
      blockType: 'callToAction',
      heading: 'Membership, by invitation',
      paragraph:
        'A small circle of travellers with early access to new residences and private seasons. Every application is read personally.',
      buttonText: 'Request an invitation',
      buttonUrl: '/contact',
    },
  },
  {
    name: 'CTA: Private concierge',
    slug: 'cta-private-concierge',
    block: {
      blockType: 'callToAction',
      heading: 'Your concierge, one message away',
      paragraph:
        'Tell us the occasion, the dates and what matters most. We will take care of the rest, quietly and in good time.',
      buttonText: 'Enquire privately',
      buttonUrl: '/contact',
    },
  },
  {
    name: 'CTA: The Dispatch newsletter',
    slug: 'cta-dispatch-newsletter',
    block: {
      blockType: 'callToAction',
      heading: 'The Dispatch',
      paragraph:
        'One considered letter a month: new places, quiet seasons and notes from the road. Never more, never louder.',
      buttonText: 'Join the list',
      buttonUrl: '/contact',
    },
  },
  {
    name: 'Closing: Signature',
    slug: 'closing-signature',
    block: {
      blockType: 'callToAction',
      heading: 'Until the next sunrise.',
      paragraph: 'Thank you for spending your time with us. Our door, and our terrace, stay open.',
      buttonText: 'Begin your journey',
      buttonUrl: '/contact',
    },
  },
  {
    name: 'Quote: Philosophy',
    slug: 'quote-philosophy',
    block: {
      blockType: 'pullQuote',
      quote:
        'We measure luxury in silence, in space, and in the hours nobody asked you to account for.',
      attribution: 'Our philosophy',
    },
  },
  {
    name: 'Statement: Our promise',
    slug: 'statement-our-promise',
    block: {
      blockType: 'callout',
      title: 'Our promise',
      text: 'To be attentive without being visible, and to make every stay feel as though it was arranged for you alone.',
    },
  },
]

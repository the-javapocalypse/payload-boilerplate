import { convertMarkdownToLexical, type editorConfigFactory } from '@payloadcms/richtext-lexical'
import type { Payload } from 'payload'

import type { Page } from './payload-types'

/**
 * The editable front page: a "Home" page built from blocks (hero, feature circles, latest posts,
 * cover banner), a "Journal" page that becomes the Reading posts page, and a "Newsletter" page with
 * a sign-up form. Seeded only when missing; never overwrites an editor's changes.
 */

type EditorConfig = Awaited<ReturnType<typeof editorConfigFactory.default>>

export type SectionSeed = { description: string; name: string; slug: string }

/** The magazine's sections: the header menu and the feature circles link to them. */
export const sectionCategories: SectionSeed[] = [
  { name: 'Destinations', slug: 'destinations', description: 'Places worth the journey, and the slower ways of arriving at them.' },
  { name: 'Hotels', slug: 'hotels', description: 'Rooms we would return to, and the people who made them.' },
  { name: 'Experiences', slug: 'experiences', description: 'The hours between check-in and check-out: walks, rituals, the detour that became the trip.' },
  { name: 'Gastronomy', slug: 'gastronomy', description: 'Kitchens, tables and the meal that is the reason for the journey.' },
  { name: 'Video', slug: 'video', description: 'Short films and destination diaries, shot with the same restraint as the pages.' },
  { name: 'The Magazine', slug: 'the-magazine', description: 'The quarterly in print, and the thinking behind it.' },
]

/** Which section each demo post belongs to (its first category, so cards show it as the label). */
export const postSections: Record<string, string[]> = {
  'a-desk-with-a-view-in-kyoto': ['destinations'],
  'curious-minds-elevated-taste': ['experiences'],
  'in-the-hands-of-the-regions-travellers': ['the-magazine'],
  'out-of-office': ['hotels', 'the-magazine'],
  'the-monday-that-never-started': ['experiences'],
  'the-train-from-porto': ['destinations'],
  'three-cafes-that-will-let-you-stay': ['gastronomy'],
  'travel-as-an-art-form': ['video', 'the-magazine'],
  'what-to-pack-when-the-trip-is-the-office': ['experiences'],
}

export type HomeImageSeed = { alt: string; filename: string; url: string }

/** Photographs used by the home page. Unsplash images are free to use (Unsplash License). */
export const homeImages = {
  hero: {
    alt: 'Low villas and palms along a pale beach at golden hour, the lagoon still in the foreground. InterContinental The Red Sea Resort.',
    filename: 'OOO_RED_SEA_IC_RESORT_05_020-2048x1365.jpg',
    url: 'https://www.itp.com/wp-content/uploads/2025/10/OOO_RED_SEA_IC_RESORT_05_020-2048x1365.jpg',
  },
  loungers: {
    alt: 'Two striped daybeds with folded towels on a terrace above a valley of desert hills in early light. Photo via Unsplash.',
    filename: 'photo-1445019980597-93fa8acb246c.jpg',
    url: 'https://images.unsplash.com/photo-1445019980597-93fa8acb246c?auto=format&fit=crop&w=2000&q=80&fm=jpg',
  },
  shore: {
    alt: 'A thatched beach pavilion on stilts above white sand and turquoise shallows under a stormy sky. Photo via Unsplash.',
    filename: 'photo-1499793983690-e29da59ef1c2.jpg',
    url: 'https://images.unsplash.com/photo-1499793983690-e29da59ef1c2?auto=format&fit=crop&w=2000&q=80&fm=jpg',
  },
  skyline: {
    alt: 'Dubai at dusk from above, the Burj Khalifa rising over the towers and interchanges of Sheikh Zayed Road. Photo via Unsplash.',
    filename: 'photo-1512453979798-5ea266f8880c.jpg',
    url: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=2000&q=80&fm=jpg',
  },
  watch: {
    alt: 'A steel watch with a black dial on a pale surface, cropped tight',
    filename: 'OOO0960-1-1024x683.jpg',
    url: 'https://www.itp.com/wp-content/uploads/2025/10/OOO0960-1-1024x683.jpg',
  },
} satisfies Record<string, HomeImageSeed>

/** Downloads a remote photograph into Media under `filename`. Returns nothing if it cannot be fetched. */
export async function storeRemoteImage(payload: Payload, image: HomeImageSeed): Promise<number | undefined> {
  try {
    const response = await fetch(image.url)
    if (!response.ok) {
      payload.logger.warn(`Could not fetch image (${response.status}): ${image.url}`)
      return undefined
    }
    const data = Buffer.from(await response.arrayBuffer())
    const mimetype = response.headers.get('content-type')?.split(';')[0] || 'image/jpeg'
    const doc = await payload.create({
      collection: 'media',
      data: { alt: image.alt },
      file: { data, mimetype, name: image.filename, size: data.length },
    })
    return doc.id
  } catch (error) {
    payload.logger.warn(`Could not store image: ${image.url}`)
    payload.logger.warn(error)
    return undefined
  }
}

/** Reuses a Media document with this filename (or the alt text), otherwise downloads it. */
export async function ensureImage(payload: Payload, image: HomeImageSeed): Promise<number | undefined> {
  const existing = await payload.find({
    collection: 'media',
    depth: 0,
    limit: 1,
    where: { or: [{ filename: { equals: image.filename } }, { alt: { equals: image.alt } }] },
  })
  if (existing.docs[0]) return existing.docs[0].id
  return storeRemoteImage(payload, image)
}

async function findPageBySlug(payload: Payload, slug: string): Promise<Page | undefined> {
  const found = await payload.find({
    collection: 'pages',
    depth: 0,
    draft: true,
    limit: 1,
    where: { slug: { equals: slug } },
  })
  return found.docs[0]
}

/** The home page body. Media ids may be missing (offline); the blocks then show their placeholders. */
export function homeLayout(media: Partial<Record<keyof typeof homeImages, number>>, journalPath: string): NonNullable<Page['layout']> {
  return [
    {
      blockType: 'hero',
      caption: 'InterContinental The Red Sea Resort\n25.3097° N, 36.9515° E',
      eyebrow: 'The journal of considered travel',
      headline: 'Slow light on the Red Sea',
      height: 'screen',
      image: media.hero ?? null,
      searchPlaceholder: 'Where should we take you?',
      showScrollCue: true,
      showSearch: true,
    },
    {
      blockType: 'featureCircles',
      heading: 'In this edition',
      items: [
        { image: media.skyline ?? null, label: 'Hotels', title: 'Skyscraper Sanctuary', url: '/category/hotels' },
        { image: media.shore ?? null, label: 'Destinations', title: 'The Quiet Edit', url: '/category/destinations' },
        { image: media.watch ?? null, label: 'Experiences', title: 'Travel Essentials', url: '/posts/what-to-pack-when-the-trip-is-the-office' },
      ],
    },
    {
      blockType: 'latestPosts',
      eyebrow: 'Editor’s picks',
      heading: 'The Latest from OOO',
      limit: 4,
      viewAllLabel: 'View all',
      viewAllUrl: journalPath,
    },
    {
      blockType: 'coverBanner',
      buttonText: 'Explore the latest issue',
      buttonUrl: '/category/the-magazine',
      eyebrow: 'The Magazine',
      heading: 'A Deeper Kind of Travel',
      image: media.loungers ?? null,
    },
  ]
}

/** The newsletter sign-up form (email, optional name). Reuses an existing form with that title. */
async function ensureNewsletterForm(payload: Payload, editorConfig: EditorConfig): Promise<number> {
  const existing = await payload.find({
    collection: 'forms',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: { title: { equals: 'Newsletter' } },
  })
  if (existing.docs[0]) return existing.docs[0].id
  const form = await payload.create({
    collection: 'forms',
    data: {
      confirmationMessage: convertMarkdownToLexical({
        editorConfig,
        markdown: 'Thank you. The next Dispatch will find you.',
      }),
      confirmationType: 'message',
      fields: [
        { blockType: 'email', label: 'Email', name: 'email', required: true, width: 100 },
        { blockType: 'text', label: 'First name (optional)', name: 'name', required: false, width: 100 },
      ],
      submitButtonLabel: 'Subscribe',
      title: 'Newsletter',
    },
    overrideAccess: true,
  })
  return form.id
}

export type FrontPageResult = { created: boolean; homeId: number; journalId: number; newsletterId: number }

/**
 * Creates the Home, Journal and Newsletter pages when they are missing, and only for a Home page
 * created in this run, points Reading at them (static front page + posts page) when Reading is
 * still at its defaults (latest posts, no homepage chosen). Existing pages are never touched.
 */
export async function seedFrontPage(
  payload: Payload,
  editorConfig: EditorConfig,
  authorId: number | undefined,
): Promise<FrontPageResult> {
  const author = authorId === undefined ? {} : { author: authorId }

  let journal = await findPageBySlug(payload, 'journal')
  if (!journal) {
    journal = await payload.create({
      collection: 'pages',
      data: {
        ...author,
        _status: 'published',
        layout: [],
        menuOrder: 1,
        slug: 'journal',
        title: 'Journal',
      },
    })
  }

  let newsletter = await findPageBySlug(payload, 'newsletter')
  if (!newsletter) {
    const formId = await ensureNewsletterForm(payload, editorConfig)
    newsletter = await payload.create({
      collection: 'pages',
      data: {
        ...author,
        _status: 'published',
        layout: [
          {
            blockType: 'text',
            content: convertMarkdownToLexical({
              editorConfig,
              markdown:
                'The Dispatch is our letter from the road: the stays, tables and detours we would book ourselves, sent when there is something worth saying. No noise, and you can leave whenever you like.',
            }),
          },
          { blockType: 'formBlock', form: formId },
        ],
        menuOrder: 2,
        slug: 'newsletter',
        title: 'Newsletter',
      },
    })
  }

  const existingHome = await findPageBySlug(payload, 'home')
  if (existingHome) return { created: false, homeId: existingHome.id, journalId: journal.id, newsletterId: newsletter.id }

  const media: Partial<Record<keyof typeof homeImages, number>> = {}
  for (const key of Object.keys(homeImages) as (keyof typeof homeImages)[]) {
    const id = await ensureImage(payload, homeImages[key])
    if (id !== undefined) media[key] = id
  }

  const home = await payload.create({
    collection: 'pages',
    data: {
      ...author,
      _status: 'published',
      layout: homeLayout(media, '/journal'),
      menuOrder: 0,
      meta: {
        description:
          'Out of Office: a travel journal for people who would rather find the place than follow the crowd. Hotels, destinations, tables and the stories behind them.',
      },
      slug: 'home',
      template: 'landing',
      title: 'Home',
    },
  })

  const settings = await payload.findGlobal({ depth: 0, slug: 'site-settings' })
  const untouched = settings.homepageDisplays !== 'staticPage' && settings.homepage == null && settings.postsPage == null
  if (untouched) {
    await payload.updateGlobal({
      data: { homepage: home.id, homepageDisplays: 'staticPage', postsPage: journal.id },
      slug: 'site-settings',
    })
  }

  return { created: true, homeId: home.id, journalId: journal.id, newsletterId: newsletter.id }
}

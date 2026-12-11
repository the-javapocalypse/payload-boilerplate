import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import type { Payload } from 'payload'

import { postSections, sectionCategories, seedFrontPage } from './seedHome'
import { seedPatterns, seedSyncedPatterns } from './seedPatterns'
import { siteConfig } from './site.config'

type CategorySeed = {
  description?: string
  name: string
  slug: string
}

type PostSeed = {
  category: string
  tags: string[]
  content: string
  draft?: boolean
  excerpt: string
  /** Public image to store as the hero when the post is first created. */
  hero?: { alt: string; url: string }
  publishedAt: string
  slug: string
  title: string
}

const journalCategories: CategorySeed[] = [
  { name: 'Field notes', slug: 'field-notes' },
  { name: 'City guides', slug: 'city-guides' },
  { name: 'Desk setup', slug: 'desk-setup' },
]

/** The magazine sections first (header menu), then the original journal categories. */
const categories: CategorySeed[] = [...sectionCategories, ...journalCategories]

const tags: CategorySeed[] = [
  { name: 'Remote work', slug: 'remote-work' },
  { name: 'Travel', slug: 'travel' },
  { name: 'Gear', slug: 'gear' },
]

const posts: PostSeed[] = [
  {
    title: 'The Monday that never started',
    slug: 'the-monday-that-never-started',
    tags: ['remote-work'],
    category: 'field-notes',
    publishedAt: '2026-11-28T09:00:00.000Z',
    excerpt: 'A dummy note about closing the laptop, missing the standup, and calling that a workday.',
    content: `The office lights were still on when the calendar invite moved itself to "somewhere with better coffee."

## What changed

- The standup happens at the kitchen table
- The commute is a walk to the bakery
- The laptop still overheats, just with a nicer view

This is placeholder copy for the Out Of Office blog.`,
  },
  {
    title: 'A desk with a view in Kyoto',
    slug: 'a-desk-with-a-view-in-kyoto',
    tags: ['travel', 'gear'],
    category: 'desk-setup',
    publishedAt: '2026-11-18T09:00:00.000Z',
    excerpt: 'Sample desk notes: one window, one noisy kettle, and a chair that is almost good enough.',
    content: `The desk faces a side street in Gion. Someone downstairs fries something excellent every afternoon, which is a problem for focus and a gift for lunch.

## On the desk

- A small lamp that is brighter than the room
- Headphones for the 7am call that is still yesterday at home
- A notebook used mostly for grocery lists

Dummy post. Replace it whenever the real trip notes show up.`,
  },
  {
    title: 'Three cafes that will let you stay',
    slug: 'three-cafes-that-will-let-you-stay',
    tags: ['remote-work', 'travel'],
    category: 'city-guides',
    publishedAt: '2026-11-09T09:00:00.000Z',
    excerpt: 'A made-up guide to three rooms that do not mind a laptop for one more hour.',
    content: `None of these places are real. They are here so the blog has something to publish.

## The list

1. **North Window** — long tables, one plug per seat, closes too early
2. **Second Cup East** — loud enough to hide a call, quiet enough to type
3. **The Corner After Four** — best after the lunch crowd leaves

Order something. The password is on the receipt.`,
  },
  {
    title: 'What to pack when the trip is the office',
    slug: 'what-to-pack-when-the-trip-is-the-office',
    tags: ['gear', 'travel'],
    category: 'field-notes',
    publishedAt: '2026-10-22T09:00:00.000Z',
    excerpt: 'A short dummy packing list for working out of a bag.',
    content: `Pack less than you think. The dummy version of this list still has too many cables.

- Laptop and the charger you actually use
- A shirt that looks fine on camera
- Earplugs, because hotels invent noise
- One book you will not finish

Out Of Office can edit this later.`,
  },
  {
    title: 'The train from Porto',
    slug: 'the-train-from-porto',
    tags: ['travel'],
    category: 'city-guides',
    publishedAt: '2026-11-30T09:00:00.000Z',
    draft: true,
    excerpt: 'An unfinished draft about a train ride that has not been published yet.',
    content: `This one stays a draft on purpose, so the admin has something waiting to publish.

The train left on time. The notes stop here.`,
  },
  {
    title: 'Out of Office',
    slug: 'out-of-office',
    tags: ['travel'],
    category: 'field-notes',
    publishedAt: '2026-12-01T08:00:00.000Z',
    excerpt:
      'A luxury travel journal from the UAE, written for people who would rather find the place than follow the crowd.',
    hero: {
      alt: 'Overwater villas along a pale beach and turquoise lagoon',
      url: 'https://www.itp.com/wp-content/uploads/2025/10/OOO_RED_SEA_IC_RESORT_05_020-1536x1024.jpg',
    },
    content: `Out of Office is a travel journal for the curious. It is edited in the UAE and it looks for the stay, the table and the detour that have not already been worn smooth.

The brief is simple. Go where the picture is quieter than the brochure, then write it so a reader can decide whether the journey is worth taking.

## What it covers

- Far-flung stays and the design of the room itself
- Kitchens, chefs and the meal that is the reason for the trip
- Wellness that is part of the place, not a menu item
- The philanthropic work that some of these houses now treat as part of the welcome

It is a magazine, a social desk and a set of films. The same eye runs through all of them.`,
  },
  {
    title: 'Travel as an art form',
    slug: 'travel-as-an-art-form',
    tags: ['travel'],
    category: 'city-guides',
    publishedAt: '2026-11-30T18:00:00.000Z',
    excerpt:
      'Print, a forthcoming site, Instagram, short films and private gatherings: five ways the journal tells the same story.',
    hero: {
      alt: 'A round skylight above a dim interior',
      url: 'https://www.itp.com/wp-content/uploads/2025/10/000_ERTH_01_165-1024x683.jpg',
    },
    content: `The journal treats travel as something you look at as carefully as you plan. Five desks carry that.

## Five desks

- **Digital.** A site, still being built, that will suggest trips from what a reader already likes, and keep the writing as long as the page needs.
- **Print.** A quarterly you can keep. It rides with Arabian Business, Esquire Middle East and Harper's Bazaar Arabia, and spare copies sit in five-star hotels, airport lounges and private travel rooms.
- **Social.** An Instagram community built on pictures and the note underneath them.
- **Video.** Short films and destination diaries, shot with the same restraint as the pages.
- **Events.** Private dinners, destination rooms and conversations that put travellers and houses in the same place.

None of these is a separate brand. They are one point of view, told at different lengths.`,
  },
  {
    title: 'In the hands of the region’s travellers',
    slug: 'in-the-hands-of-the-regions-travellers',
    tags: ['travel'],
    category: 'city-guides',
    publishedAt: '2026-11-29T08:00:00.000Z',
    excerpt:
      'The quarterly goes out with three magazines, and on its own into hotels, lounges and the rooms where trips are actually booked.',
    hero: {
      alt: 'A watch on a pale surface, cropped tight',
      url: 'https://www.itp.com/wp-content/uploads/2025/10/OOO0960-1-1024x683.jpg',
    },
    content: `A travel journal only works if it reaches the person about to leave. Out of Office uses a print network that already sits on those tables.

Each quarter it is bound into Arabian Business, Esquire Middle East and Harper's Bazaar Arabia. That is three audiences at once: business, style and the reader who plans the trip itself. Stand-alone copies go further, into five-star hotels, airport lounges and private travel hubs across the region.

The point is proximity. The issue should be in the room when someone is deciding where to go next, not filed on a media kit.`,
  },
  {
    title: 'Curious minds, elevated taste',
    slug: 'curious-minds-elevated-taste',
    tags: ['travel'],
    category: 'field-notes',
    publishedAt: '2026-11-28T18:00:00.000Z',
    excerpt:
      'The readers are people with the means to go anywhere, and the patience to care how a place is made.',
    hero: {
      alt: 'Palms and a still pool at a tropical house',
      url: 'https://www.itp.com/wp-content/uploads/2025/10/ON-32-683x1024.jpg',
    },
    content: `The reader is not chasing a list. They have stayed in enough beautiful rooms to notice when one is only expensive.

Long relationships with hotels, chefs, designers and hosts are what open the doors. The journal's job is to take that access and turn it into a story a stranger can trust: what the place is actually like, who made it, and why it is worth the journey.

Taste, here, means editing. Leave out the excess. Keep the thing you would still remember a year later.`,
  },
]

/** Downloads a remote photograph into Media. Returns nothing if the file cannot be fetched. */
async function mediaFromUrl(payload: Payload, url: string, alt: string): Promise<string | undefined> {
  try {
    const response = await fetch(url)
    if (!response.ok) {
      payload.logger.warn(`Could not fetch hero image (${response.status}): ${url}`)
      return undefined
    }
    const data = Buffer.from(await response.arrayBuffer())
    const name = new URL(url).pathname.split('/').pop() || 'hero.jpg'
    const mimetype = response.headers.get('content-type')?.split(';')[0] || 'image/jpeg'
    const doc = await payload.create({
      collection: 'media',
      data: { alt },
      file: { data, mimetype, name, size: data.length },
    })
    return doc.id
  } catch (error) {
    payload.logger.warn(`Could not store hero image: ${url}`)
    payload.logger.warn(error)
    return undefined
  }
}

export async function seed(payload: Payload): Promise<void> {
  const editorConfig = await editorConfigFactory.default({ config: payload.config })

  const categoryIds = new Map<string, string>()

  for (const category of categories) {
    const existing = await payload.find({
      collection: 'categories',
      depth: 0,
      limit: 1,
      where: { slug: { equals: category.slug } },
    })

    const doc =
      existing.docs[0] ??
      (await payload.create({
        collection: 'categories',
        data: category,
      }))

    categoryIds.set(category.slug, doc.id)
  }

  // Tags are created lazily, only when a demo post that uses them is itself being created,
  // so an existing site never gets stray unattached demo tags.
  const tagIds = new Map<string, string>()
  async function tagId(slug: string): Promise<string | undefined> {
    const cached = tagIds.get(slug)
    if (cached !== undefined) return cached
    const seedTag = tags.find((tag) => tag.slug === slug)
    if (!seedTag) return undefined
    const existing = await payload.find({
      collection: 'tags',
      depth: 0,
      limit: 1,
      where: { slug: { equals: slug } },
    })
    const doc = existing.docs[0] ?? (await payload.create({ collection: 'tags', data: seedTag }))
    tagIds.set(slug, doc.id)
    return doc.id
  }

  // Seed never creates users. Attach the first existing user as author, if there is one.
  const firstUser = await payload.find({ collection: 'users', depth: 0, limit: 1, sort: 'id' })
  const authorId = firstUser.docs[0]?.id

  for (const post of posts) {
    const existing = await payload.find({
      collection: 'posts',
      depth: 0,
      draft: true,
      limit: 1,
      where: { slug: { equals: post.slug } },
    })

    if (existing.docs[0]) continue

    const category = categoryIds.get(post.category)
    if (category === undefined) continue
    // The post's magazine section comes first, so cards use it as their label.
    const sections = (postSections[post.slug] ?? [])
      .map((slug) => categoryIds.get(slug))
      .filter((id): id is string => id !== undefined)

    const postTags: string[] = []
    for (const slug of post.tags) {
      const id = await tagId(slug)
      if (id !== undefined) postTags.push(id)
    }

    const content = convertMarkdownToLexical({ editorConfig, markdown: post.content })
    const hero = post.hero ? await mediaFromUrl(payload, post.hero.url, post.hero.alt) : undefined
    const data = {
      ...(authorId === undefined ? {} : { author: authorId }),
      ...(hero === undefined ? {} : { hero }),
      categories: [...sections, category],
      tags: postTags,
      content,
      excerpt: post.excerpt,
      layout: [
        {
          blockType: 'text' as const,
          content,
        },
      ],
      publishedAt: post.publishedAt,
      slug: post.slug,
      title: post.title,
    }

    if (post.draft) {
      await payload.create({
        collection: 'posts',
        data,
        draft: true,
      })
      continue
    }

    const created = await payload.create({
      collection: 'posts',
      data: {
        ...data,
        _status: 'published',
      },
    })
    if (post.slug === posts[0].slug) await seedDemoComments(payload, created.id)
  }

  const pageIds = await seedPages(payload, editorConfig, authorId)
  const front = await seedFrontPage(payload, editorConfig, authorId)
  pageIds.set('journal', front.journalId)
  pageIds.set('newsletter', front.newsletterId)

  await seedPatterns(payload)
  await seedSyncedPatterns(payload)
  await seedChrome(payload, categoryIds, pageIds)

  payload.logger.info('Dummy posts are ready')
}

type PageSeed = {
  content: string
  draft?: boolean
  /** Adds the sample Contact form block (and creates the form if missing) when the page is created. */
  withForm?: boolean
  slug: string
  title: string
}

const pages: PageSeed[] = [
  {
    title: 'About',
    slug: 'about',
    content: `This is a sample page. Unlike a post, a page is not part of the blog timeline: it is for things like an about page, contact details or a colophon.

## What to put here

- Who writes this site
- What it is for
- How to get in touch

Edit or replace this page in the admin under Pages.`,
  },
  {
    title: 'Contact',
    slug: 'contact',
    draft: true,
    withForm: true,
    content: `This contact page is a draft. Add your email address or a link to your preferred channel, then publish it.`,
  },
]

/** Creates the sample pages only when no page with that slug exists (drafts included). Returns slug -> id. */
async function seedPages(
  payload: Payload,
  editorConfig: Awaited<ReturnType<typeof editorConfigFactory.default>>,
  authorId: string | undefined,
): Promise<Map<string, string>> {
  const ids = new Map<string, string>()

  for (const page of pages) {
    const existing = await payload.find({
      collection: 'pages',
      depth: 0,
      draft: true,
      limit: 1,
      where: { slug: { equals: page.slug } },
    })
    if (existing.docs[0]) continue

    // The sample form is only created together with a brand-new sample page, never on its own.
    const formId = page.withForm ? await ensureContactForm(payload, editorConfig) : undefined
    const data = {
      ...(authorId === undefined ? {} : { author: authorId }),
      layout: [
        {
          blockType: 'text' as const,
          content: convertMarkdownToLexical({ editorConfig, markdown: page.content }),
        },
        ...(formId === undefined ? [] : [{ blockType: 'formBlock' as const, form: formId }]),
      ],
      slug: page.slug,
      title: page.title,
    }

    const created = page.draft
      ? await payload.create({ collection: 'pages', data, draft: true })
      : await payload.create({ collection: 'pages', data: { ...data, _status: 'published' } })
    ids.set(page.slug, created.id)
  }

  return ids
}

type EditorConfig = Awaited<ReturnType<typeof editorConfigFactory.default>>

/** The sample "Contact" form (name, email, message). Reuses an existing form with that title. Returns its id. */
async function ensureContactForm(payload: Payload, editorConfig: EditorConfig): Promise<string> {
  const existing = await payload.find({
    collection: 'forms',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: { title: { equals: 'Contact' } },
  })
  if (existing.docs[0]) return existing.docs[0].id

  const form = await payload.create({
    collection: 'forms',
    data: {
      confirmationMessage: convertMarkdownToLexical({
        editorConfig,
        markdown: 'Thanks for getting in touch. Your message has been sent.',
      }),
      confirmationType: 'message',
      // Email sending needs an email adapter. Without one Payload only logs the message to the console.
      // Change "To" to your own address before relying on it.
      emails: [
        {
          emailFrom: '"Out Of Office" <noreply@example.test>',
          emailTo: 'owner@example.test',
          message: convertMarkdownToLexical({
            editorConfig,
            markdown: '{{name}} ({{email}}) wrote:\n\n{{message}}',
          }),
          replyTo: '{{email}}',
          subject: 'New message from {{name}}',
        },
      ],
      fields: [
        { blockType: 'text', label: 'Name', name: 'name', required: true, width: 100 },
        { blockType: 'email', label: 'Email', name: 'email', required: true, width: 100 },
        { blockType: 'textarea', label: 'Message', name: 'message', required: true, width: 100 },
      ],
      submitButtonLabel: 'Send message',
      title: 'Contact',
    },
    overrideAccess: true,
  })
  return form.id
}

async function seedChrome(
  payload: Payload,
  categoryIds: Map<string, string>,
  pageIds: Map<string, string>,
): Promise<void> {
  const settings = await payload.findGlobal({ slug: 'site-settings' })
  if (settings.id == null) {
    await payload.updateGlobal({
      slug: 'site-settings',
      data: {
        footerText: siteConfig.footerText,
        showAdminLink: true,
        showTaglineInHeader: false,
        siteTitle: siteConfig.name,
        tagline: siteConfig.tagline,
      },
    })
  }

  const categoryLinks = journalCategories.flatMap((category) => {
    const value = categoryIds.get(category.slug)
    if (value == null) return []
    return [
      {
        doc: {
          relationTo: 'categories' as const,
          value,
        },
        label: category.name,
        linkType: 'doc' as const,
        type: 'link' as const,
      },
    ]
  })

  const sectionLinks = () =>
    sectionCategories.flatMap((category) => {
      const value = categoryIds.get(category.slug)
      if (value == null) return []
      return [
        {
          doc: { relationTo: 'categories' as const, value },
          label: category.name,
          linkType: 'doc' as const,
          type: 'link' as const,
        },
      ]
    })
  const pageLink = (slug: string, label: string, appearance: 'button' | 'link' = 'link') => {
    const value = pageIds.get(slug)
    if (value == null) return []
    return [
      {
        appearance,
        doc: { relationTo: 'pages' as const, value },
        label,
        linkType: 'doc' as const,
        type: 'link' as const,
      },
    ]
  }
  const aboutLinks = () => pageLink('about', 'About')

  const header = await payload.find({
    collection: 'menus',
    depth: 0,
    limit: 1,
    where: { location: { equals: 'header' } },
  })

  if (!header.docs[0]) {
    // Only a brand-new database gets these menus; existing menus are never touched.
    await payload.create({
      collection: 'menus',
      data: {
        items: [...sectionLinks(), ...pageLink('journal', 'Journal', 'button'), ...pageLink('newsletter', 'Subscribe', 'button')],
        location: 'header',
      },
    })
  }

  const footer = await payload.find({
    collection: 'menus',
    depth: 0,
    limit: 1,
    where: { location: { equals: 'footer' } },
  })

  if (!footer.docs[0]) {
    await payload.create({
      collection: 'menus',
      data: {
        items: [
          { children: sectionLinks(), label: 'Sections', type: 'dropdown' },
          { children: categoryLinks, label: 'Journal', type: 'dropdown' },
          {
            children: [...pageLink('journal', 'All stories'), ...aboutLinks(), ...pageLink('newsletter', 'Newsletter')],
            label: 'Out of Office',
            type: 'dropdown',
          },
        ],
        location: 'footer',
      },
    })
  }
}

/** Demo comments on the first demo post, only when that post was just created and has none. */
async function seedDemoComments(payload: Payload, postId: string): Promise<void> {
  const existing = await payload.count({
    collection: 'comments',
    where: { post: { equals: postId } },
  })
  if (existing.totalDocs > 0) return

  const first = await payload.create({
    collection: 'comments',
    data: {
      authorEmail: 'sam@example.test',
      authorName: 'Sam Rivera',
      body: 'Closing the laptop at noon and calling it a workday is a skill. Taking notes.',
      post: postId,
      status: 'approved',
    },
  })
  await payload.create({
    collection: 'comments',
    data: {
      authorEmail: 'priya@example.test',
      authorName: 'Priya Nair',
      body: 'Agreed. The bakery commute is the best part of remote work.',
      parent: first.id,
      post: postId,
      status: 'approved',
    },
  })
  await payload.create({
    collection: 'comments',
    data: {
      authorEmail: 'lee@example.test',
      authorName: 'Lee Chen',
      body: 'Does the standup at the kitchen table come with coffee?',
      post: postId,
      status: 'approved',
    },
  })
}

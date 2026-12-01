import { menuPlugin } from '@extantape/payload-plugin-menu'
import { presetsPlugin } from '@focus-reactive/payload-plugin-presets'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { seoPlugin } from '@payloadcms/plugin-seo'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { themeManagementPlugin } from '@kilivi/payloadcms-theme-management'
import path from 'path'
import { buildConfig } from 'payload'
import { visualEditor } from 'payload-inline-visual-editor'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Categories } from './collections/Categories'
import { Media } from './collections/Media'
import { Posts } from './collections/Posts'
import { Tags } from './collections/Tags'
import { Users } from './collections/Users'
import { SiteSettings } from './globals/SiteSettings'
import { menuRoutes } from './menus'
import { seed } from './seed'
import { siteConfig } from './site.config'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    user: Users.slug,
    meta: {
      titleSuffix: `- ${siteConfig.name}`,
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [Posts, Categories, Tags, Media, Users],
  globals: [SiteSettings],
  onInit: async (payload) => {
    await seed(payload)
  },
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: sqliteAdapter({
    client: {
      url: process.env.DATABASE_URL || '',
    },
    push: false,
    migrationDir: path.resolve(dirname, 'migrations'),
  }),
  sharp,
  plugins: [
    themeManagementPlugin({
      useStandaloneCollection: true,
      standaloneCollectionSlug: 'appearance-settings',
      standaloneCollectionLabel: 'Appearance',
      defaultTheme: 'cool',
      livePreview: {
        enabled: true,
        pageCollection: 'posts',
        pageSlug: 'home',
        url: () => {
          const params = new URLSearchParams({
            path: '/',
            previewSecret: process.env.PREVIEW_SECRET || '',
          })
          return `/next/preview?${params.toString()}`
        },
      },
    }),
    visualEditor(),
    seoPlugin({
      collections: ['posts'],
      uploadsCollection: 'media',
      tabbedUI: true,
      generateTitle: async ({ doc, req }) => {
        let siteTitle: string = siteConfig.name
        try {
          const settings = await req.payload.findGlobal({ slug: 'site-settings' })
          if (typeof settings.siteTitle === 'string' && settings.siteTitle.trim()) {
            siteTitle = settings.siteTitle.trim()
          }
        } catch {
          // fall back to the config default
        }
        const title = typeof doc?.title === 'string' ? doc.title.trim() : ''
        return title ? `${title} — ${siteTitle}` : siteTitle
      },
      generateDescription: ({ doc }) => (typeof doc?.excerpt === 'string' ? doc.excerpt : ''),
      generateURL: ({ doc }) => {
        const slug = typeof doc?.slug === 'string' ? doc.slug : ''
        return slug ? `/posts/${slug}` : '/'
      },
    }),
    presetsPlugin({ mediaCollection: 'media' }),
    menuPlugin({
      routes: menuRoutes,
      linkCollections: ['posts', 'categories', 'tags'],
      group: 'Site',
    }),
  ],
})

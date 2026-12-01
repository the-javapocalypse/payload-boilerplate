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
import { Users } from './collections/Users'
import { SiteSettings } from './globals/SiteSettings'
import { menuRoutes } from './menus'
import { seed } from './seed'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    user: Users.slug,
    meta: {
      titleSuffix: '- Out Of Office',
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [Posts, Categories, Media, Users],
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
      generateTitle: ({ doc }) => {
        const title = typeof doc?.title === 'string' ? doc.title.trim() : ''
        return title ? `${title} — Out Of Office` : 'Out Of Office'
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
      linkCollections: ['posts', 'categories'],
      group: 'Site',
    }),
  ],
})

import { menuPlugin } from '@extantape/payload-plugin-menu'
import { presetsPlugin } from '@focus-reactive/payload-plugin-presets'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { formBuilderPlugin } from '@payloadcms/plugin-form-builder'
import { nestedDocsPlugin } from '@payloadcms/plugin-nested-docs'
import { redirectsPlugin } from '@payloadcms/plugin-redirects'
import { seoPlugin } from '@payloadcms/plugin-seo'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { themeManagementPlugin } from '@kilivi/payloadcms-theme-management'
import path from 'path'
import { buildConfig } from 'payload'
import { visualEditor } from 'payload-inline-visual-editor'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Comments } from './collections/Comments'
import { Categories } from './collections/Categories'
import { Media } from './collections/Media'
import { Pages } from './collections/Pages'
import { Posts } from './collections/Posts'
import { ReusableBlocks } from './collections/ReusableBlocks'
import { Tags } from './collections/Tags'
import { Users } from './collections/Users'
import { SiteSettings } from './globals/SiteSettings'
import { Themes } from './globals/Themes'
import { wordpressNavigation } from './admin/navigation'
import { menuRoutes } from './menus'
import { themeAdminEndpoints } from './themes/adminEndpoints'
import { seed } from './seed'
import { siteConfig } from './site.config'
import { isAdmin, isAdminOrEditor } from './access'
import { buildPagePath } from './utilities/pages'
import { revalidateRedirectsAfterChange, revalidateRedirectsAfterDelete } from './utilities/slugRedirects'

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
    components: {
      views: {
        dashboard: { Component: '/admin/dashboard/Dashboard#Dashboard' },
        themes: { Component: '/admin/themes/ThemesView#ThemesView', path: '/themes' },
      },
    },
  },
  endpoints: themeAdminEndpoints,
  collections: [Posts, Pages, Categories, Tags, ReusableBlocks, Comments, Media, Users],
  globals: [SiteSettings, Themes],
  jobs: {
    // Runs scheduled publish/unpublish jobs. Not for serverless hosts: call the jobs run endpoint from a cron there.
    autoRun: [{ cron: '* * * * *', limit: 10, queue: 'default' }],
    // Tests drive jobs by hand (payload.jobs.run), so no background poller under vitest.
    shouldAutoRun: () => !process.env.VITEST,
  },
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
    // Must run before the SEO plugin: tabbedUI wraps fields in tabs, which hides `parent` from this plugin.
    nestedDocsPlugin({
      collections: ['pages'],
      generateLabel: (_, doc) => (typeof doc.title === 'string' ? doc.title : ''),
      generateURL: (docs) => buildPagePath(docs.map((doc) => (typeof doc.slug === 'string' ? doc.slug : ''))),
    }),
    themeManagementPlugin({
      useStandaloneCollection: true,
      standaloneCollectionSlug: 'appearance-settings',
      standaloneCollectionLabel: 'Customize',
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
      collections: ['posts', 'pages'],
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
      generateURL: ({ collectionSlug, doc }) => {
        const slug = typeof doc?.slug === 'string' ? doc.slug : ''
        if (collectionSlug === 'pages') {
          const crumbs = Array.isArray(doc?.breadcrumbs) ? doc.breadcrumbs : []
          const url = crumbs[crumbs.length - 1]?.url
          return typeof url === 'string' && url ? url : slug ? `/${slug}` : '/'
        }
        return slug ? `/posts/${slug}` : '/'
      },
    }),
    presetsPlugin({ mediaCollection: 'media' }),
    formBuilderPlugin({
      fields: {
        checkbox: true,
        country: false,
        email: true,
        message: true,
        number: true,
        payment: false,
        select: true,
        state: false,
        text: true,
        textarea: true,
        upload: false,
      },
      formOverrides: {
        access: { create: isAdminOrEditor, delete: isAdminOrEditor, read: isAdminOrEditor, update: isAdminOrEditor },
        admin: { group: 'Forms' },
        labels: { plural: 'Forms', singular: 'Form' },
      },
      formSubmissionOverrides: {
        // Public submissions only arrive through the server action in `src/frontend/forms`, which
        // creates them with overrideAccess after validation and anti-spam checks. No direct API create.
        access: { create: () => false, delete: isAdmin, read: isAdminOrEditor, update: () => false },
        admin: { group: 'Forms' },
        fields: ({ defaultFields }) => [
          ...defaultFields,
          {
            name: 'ipHash',
            type: 'text',
            index: true,
            access: { create: () => false, read: () => false, update: () => false },
            admin: { hidden: true },
          },
        ],
        labels: { plural: 'Submissions', singular: 'Submission' },
      },
    }),
    // Redirects live in Site > Redirects. Posts and pages also get an automatic redirect when their URL
    // changes (see utilities/slugRedirects.ts). Applied at request time by src/proxy.ts.
    redirectsPlugin({
      collections: ['posts', 'pages'],
      redirectTypes: ['301', '302'],
      redirectTypeFieldOverride: { defaultValue: '301', label: 'Redirect type' },
      overrides: {
        access: { create: isAdminOrEditor, delete: isAdminOrEditor, read: isAdminOrEditor, update: isAdminOrEditor },
        admin: { group: 'Settings' },
        hooks: { afterChange: [revalidateRedirectsAfterChange], afterDelete: [revalidateRedirectsAfterDelete] },
      },
    }),
    menuPlugin({
      routes: menuRoutes,
      linkCollections: ['posts', 'pages', 'categories', 'tags'],
      group: 'Appearance',
    }),
    // Must stay last: regroups and reorders every collection/global (including plugin ones) into the WordPress-style sidebar.
    wordpressNavigation,
  ],
})

import { menuPlugin } from '@extantape/payload-plugin-menu'
import { presetsPlugin } from '@focus-reactive/payload-plugin-presets'
import { mongooseAdapter } from '@payloadcms/db-mongodb'
import { s3Storage } from '@payloadcms/storage-s3'
import { formBuilderPlugin } from '@payloadcms/plugin-form-builder'
import { nestedDocsPlugin } from '@payloadcms/plugin-nested-docs'
import { redirectsPlugin } from '@payloadcms/plugin-redirects'
import { seoPlugin } from '@payloadcms/plugin-seo'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { themeManagementPlugin } from '@kilivi/payloadcms-theme-management'
import path from 'path'
import { buildConfig, type Field, type Plugin } from 'payload'
import { visualEditor } from 'payload-inline-visual-editor'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { AdCreatives } from './collections/AdCreatives'
import { AdPlacements } from './collections/AdPlacements'
import { AdSlotTypes } from './collections/AdSlotTypes'
import { adsTabPlugin } from './collections/postAdsFields'
import { imageOnly } from './utilities/mediaFilters'
import { s3Credentials } from './utilities/s3'
import { Comments } from './collections/Comments'
import { Feeds } from './collections/Feeds'
import { canRunJobs, importFeedTask, queueDueFeedsTask } from './feeds/jobs'
import { Categories } from './collections/Categories'
import { Media } from './collections/Media'
import { Pages } from './collections/Pages'
import { Posts } from './collections/Posts'
import { ReusableBlocks } from './collections/ReusableBlocks'
import { Tags } from './collections/Tags'
import { Users } from './collections/Users'
import { AdSettings } from './globals/AdSettings'
import { SiteSettings } from './globals/SiteSettings'
import { Themes } from './globals/Themes'
import { wordpressNavigation } from './admin/navigation'
import { cacheRevalidation } from './cacheRevalidation'
import { menuRoutes } from './menus'
import { themeAdminEndpoints } from './themes/adminEndpoints'
import { seed } from './seed'
import { seedAds } from './seedAds'
import { siteConfig } from './site.config'
import { buildEmailAdapter, describeEmailMode, parseEmailEnv } from './email/adapter'
import { withConfiguredSender } from './email/forms'
import { isAdmin, isAdminOrEditor, isLoggedIn } from './access'
import { csrfOrigins, requirePayloadSecret } from './utilities/security'
import { generateHomePreviewPath } from './utilities/generatePreviewPath'
import { buildPagePath } from './utilities/pages'
import { revalidateRedirectsAfterChange, revalidateRedirectsAfterDelete } from './utilities/slugRedirects'

/** The Appearance global (theme management plugin) lets any logged-in user write; limit it to admin/editor. */
const restrictAppearance: Plugin = (incoming) => ({
  ...incoming,
  globals: (incoming.globals ?? []).map((global) =>
    global.slug === 'appearance-settings'
      ? {
          ...global,
          access: { ...global.access, update: isAdminOrEditor },
          admin: {
            ...global.admin,
            components: {
              ...global.admin?.components,
              elements: {
                ...global.admin?.components?.elements,
                beforeDocumentControls: ['/admin/preview/LivePreviewAlwaysOn#LivePreviewAlwaysOn'],
              },
            },
          },
        }
      : global,
  ),
})

/** SMTP comes from env; without SMTP_HOST mail stays in Payload's log-only fallback. Never throws. */
const emailSettings = parseEmailEnv(process.env)

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    user: Users.slug,
    meta: {
      titleSuffix: `- ${siteConfig.name}`,
      // ITP brand assets from public/brand (rebuild with scripts/build-brand-assets.mjs).
      icons: [
        { rel: 'icon', type: 'image/svg+xml', url: '/brand/icon.svg' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', url: '/brand/favicon-32.png' },
        { rel: 'shortcut icon', url: '/brand/favicon.ico' },
        { rel: 'apple-touch-icon', sizes: '180x180', url: '/brand/apple-touch-icon.png' },
      ],
      openGraph: { images: [{ url: '/brand/og-image.png', width: 1200, height: 630 }] },
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
    components: {
      // Analytics (src/admin/analytics): sidebar entry for administrators and editors.
      beforeNavLinks: ['/admin/analytics/AnalyticsNavLink#AnalyticsNavLink'],
      graphics: {
        Icon: '/admin/brand/Icon#Icon',
        Logo: '/admin/brand/Logo#Logo',
      },
      views: {
        analytics: { Component: '/admin/analytics/AnalyticsView#AnalyticsView', path: '/analytics' },
        dashboard: { Component: '/admin/dashboard/Dashboard#Dashboard' },
        themes: { Component: '/admin/themes/ThemesView#ThemesView', path: '/themes' },
      },
    },
  },
  endpoints: themeAdminEndpoints,
  collections: [Posts, Pages, Categories, Tags, Feeds, ReusableBlocks, Comments, Media, Users, AdSlotTypes, AdPlacements, AdCreatives],
  globals: [SiteSettings, Themes, AdSettings],
  jobs: {
    // Runs scheduled publish/unpublish jobs and the feed importer queue. Not for serverless hosts: there
    // vercel.json calls /api/payload-jobs/run on a schedule instead (see docs/operations.md).
    autoRun: [
      { cron: '* * * * *', limit: 10, queue: 'default' },
      { cron: '* * * * *', limit: 10, queue: 'feeds' },
    ],
    // Tests drive jobs by hand (payload.jobs.run), so no background poller under vitest.
    shouldAutoRun: () => !process.env.VITEST,
    // Administrators, or Vercel Cron / a self-hosted cron sending `Authorization: Bearer $CRON_SECRET`.
    access: { run: canRunJobs },
    tasks: [importFeedTask, queueDueFeedsTask],
  },
  // Images and videos up to 50 MB (the request limit leaves room for the form fields around the file).
  upload: { limits: { fileSize: 50 * 1024 * 1024 }, requestSizeLimit: 52 * 1024 * 1024 },
  email: buildEmailAdapter(emailSettings),
  onInit: async (payload) => {
    payload.logger.info(describeEmailMode(emailSettings))
    await seed(payload)
    await seedAds(payload)
  },
  editor: lexicalEditor(),
  secret: requirePayloadSecret(),
  // Cookie-authenticated requests whose Origin is not listed are treated as anonymous (CSRF defence in depth).
  csrf: csrfOrigins(),
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: mongooseAdapter({
    url: process.env.DATABASE_URL || '',
  }),
  sharp,
  plugins: [
    // Serverless hosts have no durable disk: with S3_BUCKET set, uploads go to S3 (or any S3-compatible
    // store via S3_ENDPOINT) instead of ./media. Files are still served through /api/media/file/*, so the
    // bucket stays private.
    s3Storage({
      bucket: process.env.S3_BUCKET || '',
      collections: { media: true },
      config: {
        credentials: s3Credentials(),
        endpoint: process.env.S3_ENDPOINT || undefined,
        forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
        region: process.env.S3_REGION || 'us-east-1',
      },
      // Vercel caps request bodies at 4.5 MB, so with S3 the browser uploads straight to the bucket with a
      // presigned URL. The bucket needs a CORS rule (see docs/operations.md). Ignored when the plugin is disabled.
      clientUploads: true,
      enabled: Boolean(process.env.S3_BUCKET),
    }),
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
        url: () => generateHomePreviewPath(),
      },
    }),
    restrictAppearance,
    visualEditor(),
    seoPlugin({
      collections: ['posts', 'pages'],
      uploadsCollection: 'media',
      tabbedUI: true,
      // Media can hold videos now: the social image must be an image.
      fields: ({ defaultFields }) =>
        defaultFields.map((field): Field => ('name' in field && field.name === 'image' ? ({ ...field, filterOptions: imageOnly } as Field) : field)),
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
    // After the SEO plugin: its tabbedUI makes Content | SEO, and this appends the Ads tab.
    adsTabPlugin(['posts', 'pages']),
    // Presets are reusable block layouts: everyone signed in can use them, only admin/editor manage them.
    presetsPlugin({
      mediaCollection: 'media',
      overrides: { access: { create: isAdminOrEditor, delete: isAdminOrEditor, read: isLoggedIn, update: isAdminOrEditor } },
    }),
    formBuilderPlugin({
      // Notifications go through payload.sendEmail; the sender is always the site's configured address.
      beforeEmail: withConfiguredSender(emailSettings),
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
      // Navigation is public to read; only admin/editor change it.
      access: { create: isAdminOrEditor, delete: isAdminOrEditor, read: () => true, update: isAdminOrEditor },
      group: 'Appearance',
    }),
    // Clears the cross-request caches (site settings, menus, appearance, themes) when their data changes.
    cacheRevalidation,
    // Must stay last: regroups and reorders every collection/global (including plugin ones) into the WordPress-style sidebar.
    wordpressNavigation,
  ],
})

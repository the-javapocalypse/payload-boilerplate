import type { ResolvedMenu } from '@extantape/payload-plugin-menu'
import type { ComponentType, ReactNode } from 'react'
import type { Field } from 'payload'

import type { CommentFormState } from '@/frontend/comments/actions'
import type { CommentResult } from '@/frontend/comments/submit'
import type { CommentThread } from '@/frontend/data/comments'
import type { Page, Post, SiteSetting } from '@/payload-types'
import type { PublicAuthor, SearchResult } from '@/frontend/data/archives'
import type { PostLink } from '@/frontend/data/posts'
import type { Pagination } from '@/utilities/archives'
import type { ResolvedImage } from '@/utilities/mediaSize'

export type { Pagination, PaginationItem } from '@/utilities/archives'
export type { PublicAuthor, SearchResult } from '@/frontend/data/archives'

/**
 * Theme contract. A theme is code only (templates, components, CSS); colours, fonts, navbar and
 * footer styling belong to Appearance (`@kilivi/payloadcms-theme-management`). Themes never load
 * data: core loads it and hands each template already-typed props.
 */

/** One block of a post or page body. Pages also get the landing sections (hero, feature circles, latest posts). */
export type LayoutBlock = NonNullable<Page['layout']>[number] | NonNullable<Post['layout']>[number]
export type BlockType = LayoutBlock['blockType']

export type BlockProps<T extends BlockType = BlockType> = {
  block: Extract<LayoutBlock, { blockType: T }>
  /** True for the first text block of a body (it gets the drop cap). */
  dropCap: boolean
  index: number
  /** Resolved renderers of the active theme (set by `RenderLayout`; used by blocks that render a layout themselves). */
  blocks?: ResolvedBlockRenderers
  /** How many synced patterns deep this block is rendered. Absent at the top level. */
  depth?: number
  /** Inline-editor path of this block, e.g. `layout.2`. Pass sub-paths to `payloadEditable()`. */
  path: string
}

export type BlockComponent<T extends BlockType = BlockType> = ComponentType<BlockProps<T>>

/** Block renderers keyed by `blockType`. A theme only lists the ones it overrides. */
export type BlockRenderers = { [T in BlockType]?: BlockComponent<T> }
export type ResolvedBlockRenderers = { [T in BlockType]: BlockComponent<T> }

export type MenuLocation = 'header' | 'footer'

/** Site chrome handed to the layout. */
export type ChromeProps = {
  adminPath: string
  footerMenu: ResolvedMenu
  footerText: string
  headerMenu: ResolvedMenu
  language: string
  logo: { alt: string; url: string } | null
  showAdminLink: boolean
  showTaglineInHeader: boolean
  siteTitle: string
  tagline: string
}

export type LayoutProps = ChromeProps & {
  children: ReactNode
  /** True when the active theme `supports.search`: render the header search form (`base/SearchForm`). */
  showSearch?: boolean
}

/**
 * Ad regions core hands to a template. Only the sidebar is the theme's to place: render it with
 * `base/AdRail` (wrap the page content in `base/WithAdRail`). The other regions (top, after content,
 * sticky footer, interstitial, skin) are rendered by core around the template. Absent or `sidebar: null`
 * when ads are off or no sidebar placement matches the page: then nothing is rendered.
 */
export type TemplateAds = {
  sidebar: ReactNode | null
}

type TemplateBase = {
  /** Ad regions for this page (see `TemplateAds`). Optional: a template that never renders it still works. */
  ads?: TemplateAds
  blocks: ResolvedBlockRenderers
  isDraft: boolean
}

/** The posts list (the blog index, also the posts page when Reading uses a static homepage). */
export type HomeTemplateProps = TemplateBase & {
  heading: { href: string; text: string }
  /** Null when everything fits on one page. Render with `base/Pagination`. */
  pagination: Pagination | null
  /** Already sorted, sticky first. */
  posts: Post[]
  settings: SiteSetting
}

export type ArchiveKind = 'author' | 'category' | 'date' | 'tag'

/** Category, tag, author and date archives. `title` is the visible h1 (the term name). */
export type ArchiveTemplateProps = TemplateBase & {
  /** Set for `kind: 'author'`: public fields only. */
  author?: PublicAuthor
  /** Category description or author bio. */
  description?: string
  kind: ArchiveKind
  /** "Category", "Tag", "Author" or "Month": shown above the title. */
  label: string
  pagination: Pagination | null
  posts: Post[]
  settings: SiteSetting
  title: string
}

/** Search results: published posts and pages. An empty `query` means "show the search form". */
export type SearchTemplateProps = TemplateBase & {
  pagination: Pagination | null
  query: string
  results: SearchResult[]
  settings: SiteSetting
  totalResults: number
}

export type PostLocked = {
  /** Bound server action; submit it with a `password` field. */
  action: (formData: FormData) => Promise<void>
  failed: boolean
}

/** A neighbouring post: `title` is already display-safe (password posts read "Protected: ..."). */
export type { PostLink }

export type SingleTemplateProps = TemplateBase & {
  /** Older (`previous`) and newer (`next`) published post. Render with `base/PostNavigation`. Optional: absent in draft previews and locked posts. */
  adjacent?: { next: PostLink | null; previous: PostLink | null }
  author: string
  categories: string | null
  /**
   * The rendered comments section (the theme's `comments` template, already filled in by core), or
   * null when comments are off or unsupported. Render it after the article.
   */
  commentsSlot?: ReactNode
  /** Formatted publish date, or null when unpublished. */
  date: string | null
  hero: ResolvedImage | null
  /** Set when the post is password protected and not yet unlocked: render the password form. */
  locked?: PostLocked
  /** Null in draft mode for a post that has no saved title/slug yet. */
  post: Post | null
  readingTime: string | null
  settings: SiteSetting
}

/** Props of the `comments` template: approved, threaded comments plus everything the form needs. */
export type CommentsTemplateProps = {
  /** Why the form is hidden (closed by age), or null while comments are open. */
  closedMessage: string | null
  /** Approved comments on the post. */
  count: number
  /** Formats a comment's ISO date with the site's date settings. */
  formatDate: (iso: string) => string
  /** Props for core's `CommentForm` client component. Render `<CommentForm {...form} />`. */
  form: {
    action: (state: CommentFormState, formData: FormData) => Promise<CommentResult>
    loggedInAs: string | null
    parentId: string | null
    parentName: string | null
    postId: string
    requireNameEmail: boolean
    token: string
  }
  open: boolean
  /** Path of the post, used to build no-JS reply links (`<postPath>?replyTo=<id>#respond`). */
  postPath: string
  postTitle: string
  settings: { requireNameEmail: boolean; threadDepth: number }
  /** Top-level comments, each with nested `children`, oldest first. Already limited to approved ones. */
  threads: CommentThread[]
}

export type PageTemplateProps = TemplateBase & {
  /**
   * Set when this page is shown as the static front page (Reading settings). Render the page's
   * `h1` as the visually hidden `h1.index-title` with `siteTitle` instead of the page title: the
   * front page heading is the site title, like the posts index.
   */
  frontPage?: { siteTitle: string }
  hero: ResolvedImage | null
  /** Null in draft mode for a page that has no saved title/slug yet. */
  page: Page | null
}

export type NotFoundTemplateProps = Record<string, never>

export type PageTemplateEntry = {
  component: ComponentType<PageTemplateProps>
  label: string
}

export type ThemeTemplates = {
  archive: ComponentType<ArchiveTemplateProps>
  /** The comments section under a post. Only rendered when the theme `supports.comments`. */
  comments: ComponentType<CommentsTemplateProps>
  home: ComponentType<HomeTemplateProps>
  notFound: ComponentType<NotFoundTemplateProps>
  /** Fallback for a page whose template key has no entry in `pageTemplates`. */
  page: ComponentType<PageTemplateProps>
  /** Selectable page templates keyed by the stored value (`default`, `full-width`, ...). */
  pageTemplates: Record<string, PageTemplateEntry>
  search: ComponentType<SearchTemplateProps>
  single: ComponentType<SingleTemplateProps>
}

export type ThemeSupports = {
  comments: boolean
  menus: MenuLocation[]
  /** Show the search form in the header. Defaults to false (inherited from the parent when unset). */
  search?: boolean
  sidebar: boolean
}

/**
 * Pure metadata of a theme (`<slug>/manifest.ts`). The Payload config (collections, globals,
 * endpoints) and the admin may only depend on this, never on React components: importing a
 * theme's components from the config creates an import cycle (components -> payload.config).
 */
export type ThemeManifest = {
  /** Recommended Appearance values, applied by the "Apply recommended appearance" button in Appearance › Themes. Only unset or still-default keys are written. */
  appearanceDefaults?: Record<string, unknown>
  description: string
  name: string
  /** Theme options (stored as JSON keyed by slug in the `themes` global). */
  options?: Field[]
  /** Slug of the parent theme. Anything this theme omits falls back to it (child, parent, base). */
  parent?: string
  /** Page templates this theme adds (stored value -> label), shown in the Pages `template` select. */
  pageTemplates?: Record<string, { label: string }>
  /** Public path, e.g. `/themes/<slug>/screenshot.png` (file under `public/themes/<slug>/`). */
  screenshot: string
  slug: string
  supports: ThemeSupports
  version: string
}

/** The components of a theme (`<slug>/theme.tsx`), paired with its manifest by `defineTheme`. */
export type ThemeComponents<M extends ThemeManifest = ThemeManifest> = {
  blocks?: BlockRenderers
  /** Replaces the chrome (header, `<main>`, footer). Receives the page as `children`. */
  Layout?: ComponentType<LayoutProps>
  templates: Partial<Omit<ThemeTemplates, 'pageTemplates'>> & {
    /** One component per key declared in `manifest.pageTemplates`. */
    pageTemplates?: { [K in keyof NonNullable<M['pageTemplates']>]: ComponentType<PageTemplateProps> }
  }
}

/** Manifest plus components, with page template labels merged in. */
export type ThemeDefinition = ThemeManifest & {
  blocks?: BlockRenderers
  Layout?: ComponentType<LayoutProps>
  templates: Partial<Omit<ThemeTemplates, 'pageTemplates'>> & {
    pageTemplates?: Record<string, PageTemplateEntry>
  }
}

/** The shape of the root theme: nothing optional, so every fallback chain ends somewhere. */
export type BaseThemeDefinition = ThemeDefinition & {
  Layout: ComponentType<LayoutProps>
  blocks: ResolvedBlockRenderers
  templates: ThemeTemplates
}

export function defineThemeManifest<const T extends ThemeManifest>(manifest: T): T {
  return manifest
}

export function defineTheme<const M extends ThemeManifest>(manifest: M, components: ThemeComponents<M>): ThemeDefinition {
  const pageTemplates: Record<string, PageTemplateEntry> = {}
  for (const [key, component] of Object.entries(components.templates.pageTemplates ?? {})) {
    pageTemplates[key] = {
      component: component as ComponentType<PageTemplateProps>,
      label: manifest.pageTemplates?.[key]?.label ?? key,
    }
  }
  return {
    ...manifest,
    blocks: components.blocks,
    Layout: components.Layout,
    templates: { ...components.templates, pageTemplates },
  }
}

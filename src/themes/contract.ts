import type { ResolvedMenu } from '@extantape/payload-plugin-menu'
import type { ComponentType, ReactNode } from 'react'
import type { Field } from 'payload'

import type { CommentFormState } from '@/frontend/comments/actions'
import type { CommentResult } from '@/frontend/comments/submit'
import type { CommentThread } from '@/frontend/data/comments'
import type { Page, Post, SiteSetting } from '@/payload-types'
import type { ResolvedImage } from '@/utilities/mediaSize'

/**
 * Theme contract. A theme is code only (templates, components, CSS); colours, fonts, navbar and
 * footer styling belong to Appearance (`@kilivi/payloadcms-theme-management`). Themes never load
 * data: core loads it and hands each template already-typed props.
 */

/** One block of a post or page body. */
export type LayoutBlock = NonNullable<Post['layout']>[number]
export type BlockType = LayoutBlock['blockType']

export type BlockProps<T extends BlockType = BlockType> = {
  block: Extract<LayoutBlock, { blockType: T }>
  /** True for the first text block of a body (it gets the drop cap). */
  dropCap: boolean
  index: number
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

export type LayoutProps = ChromeProps & { children: ReactNode }

type TemplateBase = {
  blocks: ResolvedBlockRenderers
  isDraft: boolean
}

/** The posts list (homepage, with the optional `?category=` / `?tag=` filters). */
export type HomeTemplateProps = TemplateBase & {
  heading: { href: string; text: string }
  /** Already sorted, sticky first. */
  posts: Post[]
  settings: SiteSetting
}

/** Same data as the home list. Used for taxonomy/author/date archives (Phase 3). */
export type ArchiveTemplateProps = HomeTemplateProps & { description?: string }

export type SearchTemplateProps = TemplateBase & {
  posts: Post[]
  query: string
  settings: SiteSetting
}

export type PostLocked = {
  /** Bound server action; submit it with a `password` field. */
  action: (formData: FormData) => Promise<void>
  failed: boolean
}

export type SingleTemplateProps = TemplateBase & {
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
    parentId: number | null
    parentName: string | null
    postId: number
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
  sidebar: boolean
}

export type ThemeDefinition = {
  /** Recommended Appearance values, applied by the "Apply recommended appearance" button in Appearance › Themes. Only unset or still-default keys are written. */
  appearanceDefaults?: Record<string, unknown>
  blocks?: BlockRenderers
  description: string
  /** Replaces the chrome (header, `<main>`, footer). Receives the page as `children`. */
  Layout?: ComponentType<LayoutProps>
  name: string
  /** Theme options (stored as JSON keyed by slug in the `themes` global). */
  options?: Field[]
  /** Slug of the parent theme. Anything this theme omits falls back to it (child, parent, base). */
  parent?: string
  /** Public path, e.g. `/themes/<slug>/screenshot.png` (file under `public/themes/<slug>/`). */
  screenshot: string
  slug: string
  supports: ThemeSupports
  templates: Partial<Omit<ThemeTemplates, 'pageTemplates'>> & {
    pageTemplates?: Record<string, PageTemplateEntry>
  }
  version: string
}

/** The shape of the root theme: nothing optional, so every fallback chain ends somewhere. */
export type BaseThemeDefinition = ThemeDefinition & {
  Layout: ComponentType<LayoutProps>
  blocks: ResolvedBlockRenderers
  templates: ThemeTemplates
}

export function defineTheme<T extends ThemeDefinition>(theme: T): T {
  return theme
}

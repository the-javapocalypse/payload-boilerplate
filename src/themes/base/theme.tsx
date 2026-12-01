import { defineTheme, type BaseThemeDefinition } from '../contract'
import { baseBlocks } from './blocks'
import { Layout } from './Layout'
import { Archive } from './templates/Archive'
import { Comments } from './templates/Comments'
import { Home } from './templates/Home'
import { NotFound } from './templates/NotFound'
import { DefaultPage, FullWidthPage, LandingPage } from './templates/Page'
import { Search } from './templates/Search'
import { Single } from './templates/Single'

/** The minimal parent of every theme: complete markup, almost no styling. */
const base = defineTheme({
  blocks: baseBlocks,
  description: 'Minimal, unopinionated markup and styling. The parent every theme falls back to.',
  Layout,
  name: 'Base',
  screenshot: '/themes/base/screenshot.png',
  slug: 'base',
  supports: { comments: true, menus: ['header', 'footer'], sidebar: false },
  templates: {
    archive: Archive,
    comments: Comments,
    home: Home,
    notFound: NotFound,
    page: DefaultPage,
    pageTemplates: {
      default: { component: DefaultPage, label: 'Default' },
      'full-width': { component: FullWidthPage, label: 'Full width' },
      landing: { component: LandingPage, label: 'Landing (full width, no title)' },
    },
    search: Search,
    single: Single,
  },
  version: '1.0.0',
}) satisfies BaseThemeDefinition

export default base

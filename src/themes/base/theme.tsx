import { defineTheme, type BaseThemeDefinition } from '../contract'
import { baseBlocks } from './blocks'
import { Layout } from './Layout'
import manifest from './manifest'
import { Archive } from './templates/Archive'
import { Comments } from './templates/Comments'
import { Home } from './templates/Home'
import { NotFound } from './templates/NotFound'
import { DefaultPage, FullWidthPage, LandingPage } from './templates/Page'
import { Search } from './templates/Search'
import { Single } from './templates/Single'

const base = defineTheme(manifest, {
  blocks: baseBlocks,
  Layout,
  templates: {
    archive: Archive,
    comments: Comments,
    home: Home,
    notFound: NotFound,
    page: DefaultPage,
    pageTemplates: {
      default: DefaultPage,
      'full-width': FullWidthPage,
      landing: LandingPage,
    },
    search: Search,
    single: Single,
  },
}) as BaseThemeDefinition

export default base

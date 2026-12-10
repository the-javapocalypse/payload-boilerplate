import { defineTheme } from '../contract'
import { oooBlocks } from './blocks'
import { Layout } from './Layout'
import manifest from './manifest'
import { Archive } from './templates/Archive'
import { Home } from './templates/Home'
import { NotFound } from './templates/NotFound'
import { WidePage } from './templates/Page'
import { Search } from './templates/Search'
import { Single } from './templates/Single'

export default defineTheme(manifest, {
  blocks: oooBlocks,
  Layout,
  templates: {
    archive: Archive,
    home: Home,
    notFound: NotFound,
    pageTemplates: { wide: WidePage },
    search: Search,
    single: Single,
  },
})

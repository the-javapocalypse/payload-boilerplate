import { defineTheme } from '../contract'
import { magazineBlocks } from './blocks'
import { Layout } from './Layout'
import manifest from './manifest'
import { Archive } from './templates/Archive'
import { Home } from './templates/Home'
import { WidePage } from './templates/Page'
import { Search } from './templates/Search'
import { Single } from './templates/Single'

export default defineTheme(manifest, {
  blocks: { pullQuote: magazineBlocks.pullQuote },
  Layout,
  templates: {
    archive: Archive,
    home: Home,
    pageTemplates: { wide: WidePage },
    search: Search,
    single: Single,
  },
})

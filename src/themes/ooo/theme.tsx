import { defineTheme } from '../contract'
import { Layout } from './Layout'
import manifest from './manifest'
import { Archive } from './templates/Archive'
import { Home } from './templates/Home'
import { WidePage } from './templates/Page'
import { Search } from './templates/Search'
import { Single } from './templates/Single'

export default defineTheme(manifest, {
  Layout,
  templates: {
    archive: Archive,
    home: Home,
    pageTemplates: { wide: WidePage },
    search: Search,
    single: Single,
  },
})

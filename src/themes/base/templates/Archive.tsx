import React from 'react'

import type { ArchiveTemplateProps } from '../../contract'
import { Home } from './Home'

/** Taxonomy/author/date archives share the posts list until a theme needs something different. */
export function Archive(props: ArchiveTemplateProps) {
  return <Home {...props} />
}

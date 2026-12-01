import { VisualEditing } from '@payload-inline-visual-editor/react'
import React from 'react'

import { RefreshRouteOnSave } from './RefreshRouteOnSave'

function serverURL(): string {
  return process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'
}

/**
 * Live preview and inline visual editing hooks. Core mounts these around every theme template so
 * themes cannot drop them. `refresh` mounts `RefreshRouteOnSave`; `visualEditing` mounts the editor.
 */
export function PreviewTools({
  isDraft,
  refresh = isDraft,
  visualEditing = false,
}: {
  isDraft: boolean
  refresh?: boolean
  visualEditing?: boolean
}) {
  return (
    <>
      {refresh ? <RefreshRouteOnSave /> : null}
      {visualEditing ? <VisualEditing draft={isDraft} serverURL={serverURL()} /> : null}
    </>
  )
}

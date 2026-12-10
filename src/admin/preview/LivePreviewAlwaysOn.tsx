'use client'

import { useLivePreviewContext } from '@payloadcms/ui'
import { useEffect } from 'react'

/**
 * Keeps Live Preview on for settings globals and hides the on/off eye button. Payload remembers the
 * toggle per user, so a stored "off" would otherwise leave an editor with no preview and no
 * visible way back. The style tag only exists while this document is open.
 */
export function LivePreviewAlwaysOn() {
  const { isLivePreviewing, setIsLivePreviewing } = useLivePreviewContext()

  useEffect(() => {
    if (!isLivePreviewing) setIsLivePreviewing(true)
  }, [isLivePreviewing, setIsLivePreviewing])

  return <style>{'#live-preview-toggler{display:none!important}'}</style>
}

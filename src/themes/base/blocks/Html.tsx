import React from 'react'

import type { BlockComponent } from '../../contract'

/**
 * Outputs the stored HTML unfiltered. Safe only because just administrators can write `code`
 * (field access on the block). See docs/themes.md, "Custom HTML block".
 */
export const HtmlBlock: BlockComponent<'html'> = ({ block }) =>
  block.code ? <div className="block-html" dangerouslySetInnerHTML={{ __html: block.code }} /> : null

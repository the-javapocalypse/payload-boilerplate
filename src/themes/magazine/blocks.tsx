import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import type { BlockComponent } from '../contract'

/** A large centred pull quote. Same editable paths as the base renderer. */
const PullQuoteBlock: BlockComponent<'pullQuote'> = ({ block, path }) => (
  <blockquote className="pull-quote pull-quote--magazine">
    <p {...payloadEditable(`${path}.quote`)}>{block.quote}</p>
    {block.attribution ? (
      <footer {...payloadEditable(`${path}.attribution`)}>{block.attribution}</footer>
    ) : null}
  </blockquote>
)

export const magazineBlocks = { pullQuote: PullQuoteBlock }

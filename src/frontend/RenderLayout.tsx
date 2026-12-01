import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import type { BlockProps, BlockType, LayoutBlock, ResolvedBlockRenderers } from '@/themes/contract'

function rowId(id: number | string | null | undefined): string | null {
  if (id === null || id === undefined) return null
  return String(id)
}

function BlockView({
  block,
  blocks,
  dropCap,
  index,
}: {
  block: LayoutBlock
  blocks: ResolvedBlockRenderers
  dropCap: boolean
  index: number
}) {
  // The renderer map is keyed by blockType, so the lookup is correct by construction.
  const Renderer = blocks[block.blockType as BlockType] as React.ComponentType<BlockProps> | undefined
  if (!Renderer) return null
  return <Renderer block={block} dropCap={dropCap} index={index} path={`layout.${index}`} />
}

/**
 * Wraps each block in the inline-editor row markers and hands it to the (theme-resolved) renderer
 * for its `blockType`. Core owns the wrapper so overrides cannot break the visual editor.
 */
export function RenderLayout({
  blocks,
  layout,
}: {
  blocks: ResolvedBlockRenderers
  layout: LayoutBlock[]
}) {
  const firstTextIndex = layout.findIndex((block) => block.blockType === 'text')

  return (
    <div className="layout" {...payloadEditable.container('layout')}>
      {layout.map((block, index) => (
        <section
          className={`block block-${block.blockType}`}
          key={block.id || index}
          {...payloadEditable(`layout.${index}`, {
            row: { blockType: block.blockType, id: rowId(block.id) },
          })}
        >
          <BlockView block={block} blocks={blocks} dropCap={index === firstTextIndex} index={index} />
        </section>
      ))}
    </div>
  )
}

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
  depth,
  dropCap,
  index,
}: {
  block: LayoutBlock
  blocks: ResolvedBlockRenderers
  depth: number
  dropCap: boolean
  index: number
}) {
  // The renderer map is keyed by blockType, so the lookup is correct by construction.
  const Renderer = blocks[block.blockType as BlockType] as React.ComponentType<BlockProps> | undefined
  if (!Renderer) return null
  return <Renderer
      block={block}
      blocks={blocks}
      depth={depth}
      dropCap={dropCap}
      index={index}
      path={`layout.${index}`}
    />
}

/**
 * Wraps each block in the inline-editor row markers and hands it to the (theme-resolved) renderer
 * for its `blockType`. Core owns the wrapper so overrides cannot break the visual editor.
 */
export function RenderLayout({
  blocks,
  depth = 0,
  layout,
}: {
  blocks: ResolvedBlockRenderers
  /** Synced-pattern nesting level; 0 for a post or page body. */
  depth?: number
  layout: LayoutBlock[]
}) {
  const firstTextIndex = layout.findIndex((block) => block.blockType === 'text')

  // Inside a synced pattern the inline-editor paths (`layout.N`) would point at the wrong field, so
  // no editor markers are emitted around nested rows.
  if (depth > 0) {
    return (
      <div className="layout layout--nested">
        {layout.map((block, index) => (
          <section className={`block block-${block.blockType}`} key={block.id || index}>
            <BlockView block={block} blocks={blocks} depth={depth} dropCap={false} index={index} />
          </section>
        ))}
      </div>
    )
  }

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
          <BlockView block={block} blocks={blocks} depth={depth} dropCap={index === firstTextIndex} index={index} />
        </section>
      ))}
    </div>
  )
}

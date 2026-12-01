import { draftMode } from 'next/headers'
import { getPayload } from 'payload'
import React from 'react'

import { RenderLayout } from '@/frontend/RenderLayout'
import config from '@/payload.config'
import { canRenderReusable, loadReusablePattern, type ReusableResult } from '@/utilities/reusable'

import type { BlockComponent, LayoutBlock, ResolvedBlockRenderers } from '../../contract'

/** Pure markup: the pattern's layout, or nothing (a hint while previewing) when it is missing. */
export function ReusableView({
  blocks,
  depth,
  isDraft,
  result,
}: {
  blocks: ResolvedBlockRenderers
  depth: number
  isDraft: boolean
  result: ReusableResult
}) {
  if (result.status === 'missing' || !canRenderReusable(depth)) {
    return isDraft ? (
      <p className="reusable-missing">This synced pattern is missing, unpublished or too deeply nested.</p>
    ) : null
  }
  return (
    <div className="reusable-block">
      <RenderLayout blocks={blocks} depth={depth + 1} layout={result.layout as LayoutBlock[]} />
    </div>
  )
}

export const ReusableBlockRenderer: BlockComponent<'reusableBlock'> = async ({ block, blocks, depth }) => {
  const level = depth ?? 0
  if (!blocks || !canRenderReusable(level)) return null
  const { isEnabled: isDraft } = await draftMode()
  const payload = await getPayload({ config })
  const result = await loadReusablePattern(payload, block.pattern, { draft: isDraft })
  return <ReusableView blocks={blocks} depth={level} isDraft={isDraft} result={result} />
}

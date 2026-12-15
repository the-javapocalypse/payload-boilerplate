import React from 'react'

import { AdSlot } from '@/ads/AdSlot'

import type { BlockComponent } from '../../contract'

/**
 * An editor-placed ad slot. The DOM id is `ad-slot-<slotIndex>`, or `ad-slot-b-<block id>` when no
 * index was set. Renders nothing while the slot type is not populated. Routes drop these blocks
 * when ads are off, so no markup is output then.
 */
export const AdSlotBlock: BlockComponent<'adSlot'> = ({ block }) => {
  const type = typeof block.slotType === 'object' && block.slotType ? block.slotType : null
  if (!type) return null
  return <AdSlot index={block.slotIndex?.trim() || `b-${block.id}`} type={type} />
}

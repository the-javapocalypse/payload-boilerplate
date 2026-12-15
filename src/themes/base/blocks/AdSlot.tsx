import React from 'react'

import { AdSlot } from '@/ads/AdSlot'
import { CustomAdSlot } from '@/ads/CustomAdSlot'
import type { BlockCustomAd } from '@/ads/types'

import type { BlockComponent } from '../../contract'

/**
 * An editor-placed ad slot. The DOM id is `ad-slot-<slotIndex>`, or `ad-slot-b-<block id>` when no
 * index was set. Renders nothing while the slot type is not populated. Routes drop these blocks
 * when ads are off, so no markup is output then. With source `custom` the browser shows one of the
 * block's own uploaded ads instead of a Google slot; the route (`withAdsBody`) attaches the
 * serialized pool as `adCustom`, and a custom block without it renders nothing.
 */
export const AdSlotBlock: BlockComponent<'adSlot'> = ({ block }) => {
  const type = typeof block.slotType === 'object' && block.slotType ? block.slotType : null
  if (!type) return null
  const index = block.slotIndex?.trim() || `b-${block.id}`
  if (block.source === 'custom') {
    const custom = (block as { adCustom?: BlockCustomAd }).adCustom
    if (!custom) return null
    return <CustomAdSlot context={custom.context} index={index} isDraft={custom.draft} pool={custom.pool} type={type} />
  }
  return <AdSlot index={index} type={type} />
}

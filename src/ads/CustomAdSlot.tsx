import React from 'react'

import { parseInlineStyle, type AdSlotProps } from './AdSlot'
import { CustomAd } from './client/CustomAd'
import type { AdsClientConfig, CustomAdContext, CustomAdCreative } from './types'

export type CustomAdSlotProps = Omit<AdSlotProps, 'type'> & {
  context: Omit<CustomAdContext, 'slotType'>
  /** Draft mode: placeholder when empty, the picked ad without events otherwise. */
  isDraft?: boolean
  /** The interstitial's overlay options; set for the interstitial position only. */
  interstitial?: AdsClientConfig['interstitial']
  /** The creatives this position may show; the browser picks one (schedule, then weight). */
  pool: CustomAdCreative[]
  type: Pick<NonNullable<AdSlotProps['type']>, 'name' | 'role'> & { immediate?: boolean | null }
}

/**
 * A custom ad position. Same wrapper as a Google slot (`.code-block`, role class, `.ps-rl` for
 * in-article) so placement CSS, the rail and the device rules apply, but a `.customAd` inside it
 * instead of `.googleAds`, so `AdManager` never touches it. Nothing is rendered without creatives
 * (except in draft mode, where a placeholder shows the position).
 */
export function CustomAdSlot({ context, device, index, interstitial, isDraft = false, pool, style, type }: CustomAdSlotProps) {
  if (!pool.length && !isDraft) return null
  const role = type.role ?? 'standard'
  const inread = role === 'inread' || type.name.startsWith('inread')
  const ad = (
    <CustomAd
      {...context}
      device={device || 'all'}
      draft={isDraft}
      immediate={context.immediate || type.immediate === true}
      index={index}
      interstitial={interstitial}
      pool={pool}
      slotType={type.name}
    />
  )
  const classes = ['code-block', `code-block-${index}`, `ads-role-${role}`, 'ads-source-custom'].join(' ')
  return (
    <div className={classes} style={parseInlineStyle(style)}>
      {inread ? <div className="ps-rl">{ad}</div> : ad}
    </div>
  )
}

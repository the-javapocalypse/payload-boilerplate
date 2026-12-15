import type { CSSProperties } from 'react'
import React from 'react'

import type { AdSlotType } from '@/payload-types'

export type AdSlotProps = {
  /** `all` (default), `desktop` or `mobile`: CSS hides it on the other device class. */
  device?: 'all' | 'desktop' | 'mobile' | null
  /** Slot index: the DOM id becomes `ad-slot-<index>`. */
  index: string
  /** Inline CSS for the `.code-block` wrapper, e.g. `margin:15px auto;text-align:center`. */
  style?: string | null
  /** The slot type (its `name` becomes `data-adtype`). */
  type: Pick<AdSlotType, 'name' | 'role'>
}

/** `"margin:15px auto; text-align:center"` -> React style object. Unsafe or malformed declarations are dropped. */
export function parseInlineStyle(css: string | null | undefined): CSSProperties | undefined {
  if (!css) return undefined
  const style: Record<string, string> = {}
  for (const declaration of css.split(';')) {
    const at = declaration.indexOf(':')
    if (at < 1) continue
    const property = declaration.slice(0, at).trim().toLowerCase()
    const value = declaration.slice(at + 1).trim()
    if (!/^(?:--[a-z0-9-]+|-?[a-z][a-z-]*)$/.test(property) || !value) continue
    if (/url\s*\(|expression\s*\(|javascript:|@import|[<>{}]/i.test(value)) continue
    const key = property.startsWith('--')
      ? property
      : property.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
    style[key] = value
  }
  return Object.keys(style).length ? (style as CSSProperties) : undefined
}

/**
 * Empty slot container. GPT (via `AdManager`) turns each `.googleAds` into a slot; the creative
 * comes from Google Ad Manager. Class names and data attributes follow the Esquire markup.
 */
export function AdSlot({ device, index, style, type }: AdSlotProps) {
  const role = type.role ?? 'standard'
  const inread = role === 'inread' || type.name.startsWith('inread')
  const slot = (
    <div
      className="googleAds"
      data-adtype={type.name}
      data-device={device || 'all'}
      data-index={index}
      id={`ad-slot-${index}`}
    />
  )
  const classes = ['code-block', `code-block-${index}`, `ads-role-${role}`].join(' ')
  return (
    <div className={classes} style={parseInlineStyle(style)}>
      {inread ? <div className="ps-rl">{slot}</div> : slot}
    </div>
  )
}

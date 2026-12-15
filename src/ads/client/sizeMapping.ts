import type { ClientSlotType, SlotSize } from '../types'

/** Viewport widths of the size mapping (spec section 3): >= 992 desktop, 200-991 mobile, below that desktop. */
export const DESKTOP_MIN_WIDTH = 992
export const MOBILE_MIN_WIDTH = 200

export type SizeMappingSpec = {
  /** Every size the slot may ever get (the `defineSlot` sizes), de-duplicated. */
  all: SlotSize[]
  /** `[viewport, sizes]` entries in the order they are added: `[992,0]`, `[200,0]`, `[0,0]`. */
  mapping: Array<[[number, number], SlotSize[]]>
}

const unique = (sizes: SlotSize[]): SlotSize[] => {
  const seen = new Set<string>()
  return sizes.filter((size) => {
    const key = size.join('x')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function buildSizeMapping(type: Pick<ClientSlotType, 'desktop' | 'mobile'>): SizeMappingSpec {
  return {
    all: unique([...type.desktop, ...type.mobile]),
    mapping: [
      [[DESKTOP_MIN_WIDTH, 0], type.desktop],
      [[MOBILE_MIN_WIDTH, 0], type.mobile],
      [[0, 0], type.desktop],
    ],
  }
}

/** The sizes GPT will choose at a viewport width; empty means the slot has no ad on this device. */
export function sizesForViewport(type: Pick<ClientSlotType, 'desktop' | 'mobile'>, width: number): SlotSize[] {
  if (width >= DESKTOP_MIN_WIDTH) return type.desktop
  if (width >= MOBILE_MIN_WIDTH) return type.mobile
  return type.desktop
}

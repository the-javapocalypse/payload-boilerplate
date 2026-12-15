import type { TextFieldSingleValidation } from 'payload'

const SAFE = /^[A-Za-z0-9_-]+$/

/** Slot types are `data-adtype` values and appear in CSS selectors: letters, digits, `_` and `-` only. */
export const validateSlotTypeName: TextFieldSingleValidation = (value) => {
  if (typeof value === 'string' && SAFE.test(value)) return true
  return 'Use only letters, numbers, hyphens and underscores (no spaces).'
}

/** Prefixes of the ids the code generates itself (`ad-slot-inread<n>`, `ad-slot-b-<block id>`). */
export const RESERVED_SLOT_INDEX_PREFIXES = ['inread', 'b-'] as const

/**
 * A slot index becomes the DOM id `ad-slot-<index>`: letters, digits, `_` and `-` only, and not one of the
 * reserved prefixes. Empty is valid only where the field is optional (the ad block); a required field
 * rejects it before this runs.
 */
export const validateSlotIndex: TextFieldSingleValidation = (value) => {
  if (value == null || value === '') return true
  const text = String(value)
  if (!SAFE.test(text)) return 'Use only letters, numbers, hyphens and underscores (no spaces).'
  const lower = text.toLowerCase()
  if (RESERVED_SLOT_INDEX_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return 'Must not start with "inread" or "b-": those ids are reserved for automatic in-article and block slots.'
  }
  return true
}

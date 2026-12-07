import { describe, expect, it } from 'vitest'

import { collectFieldDefaults, deepMerge, mergeAppearanceDefaults } from '@/themes/appearanceMerge'

describe('appearanceDefaults merge', () => {
  const schemaDefaults = { 'themeConfiguration.theme': 'cool', 'themeConfiguration.borderRadius': 'medium' }

  it('applies only keys that are unset or still at the plugin default', () => {
    const current = { themeConfiguration: { theme: 'real-estate', borderRadius: 'medium', spacing: '' } }
    const recommended = { themeConfiguration: { theme: 'minimal', borderRadius: 'none', spacing: 'large' } }
    const { applied, patch } = mergeAppearanceDefaults(current, recommended, schemaDefaults)
    expect(applied.sort()).toEqual(['themeConfiguration.borderRadius', 'themeConfiguration.spacing'])
    expect(patch).toEqual({ themeConfiguration: { borderRadius: 'none', spacing: 'large' } })
  })

  it('never overwrites an editor choice and skips no-op values', () => {
    const current = { themeConfiguration: { theme: 'cool' } }
    expect(mergeAppearanceDefaults(current, { themeConfiguration: { theme: 'cool' } }, schemaDefaults).applied).toEqual([])
    const chosen = { themeConfiguration: { theme: 'neon' } }
    expect(mergeAppearanceDefaults(chosen, { themeConfiguration: { theme: 'x' } }, schemaDefaults).patch).toEqual({})
  })

  it('deep merges a patch and collects defaults through groups and tabs', () => {
    expect(deepMerge({ a: { b: 1, c: 2 } }, { a: { b: 3 } })).toEqual({ a: { b: 3, c: 2 } })
    const defaults = collectFieldDefaults([
      { name: 'g', type: 'group', fields: [{ name: 'x', type: 'text', defaultValue: 'd' }] },
      { type: 'tabs', tabs: [{ fields: [{ name: 'y', type: 'text', defaultValue: 'e' }] }] },
    ])
    expect(defaults).toEqual({ 'g.x': 'd', y: 'e' })
  })
})

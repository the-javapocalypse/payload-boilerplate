import '../helpers/nextMocks'

import { existsSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { catalogPresets, classicPresets } from '@/presetCatalog'
import { PRESET_PREVIEW_DIR, presetNames, seedPatterns } from '@/seedPatterns'

import { getTestPayload } from '../helpers/payload'

const allPresets = [...classicPresets, ...catalogPresets]

describe('preset catalog', () => {
  it('has unique names and slugs, a prefix style and at least 12 designed presets', () => {
    expect(catalogPresets.length).toBeGreaterThanOrEqual(12)
    expect(new Set(presetNames).size).toBe(presetNames.length)
    expect(new Set(allPresets.map((preset) => preset.slug)).size).toBe(allPresets.length)
    expect(presetNames).toHaveLength(22)
    for (const preset of catalogPresets) {
      expect(preset.name).toMatch(/^[A-Z][A-Za-z]+: /)
          }
  })

  it('ships a preview PNG for every preset', () => {
    for (const preset of allPresets) {
      const file = path.join(PRESET_PREVIEW_DIR, `${preset.slug}.png`)
      expect(existsSync(file), `${file} exists`).toBe(true)
      expect(statSync(file).size).toBeGreaterThan(10_000)
    }
  })

  it('keeps the copy free of placeholder text', () => {
    const text = JSON.stringify(allPresets.map((preset) => preset.block)).toLowerCase()
    expect(text).not.toMatch(/lorem|sample|welcome to our website/)
  })
})

describe('seeded presets', () => {
  it('stores every preset once, with valid blocks and a preview image', async () => {
    const payload = await getTestPayload()
    for (const name of presetNames) {
      const found = await payload.find({ collection: 'presets', depth: 1, limit: 5, where: { name: { equals: name } } })
      expect(found.docs, name).toHaveLength(1)
      const preset = found.docs[0]
      expect(preset.presetBlock.length).toBeGreaterThan(0)
      expect(typeof preset.preview === 'object' && preset.preview?.mimeType).toBe('image/png')
    }
  })

  it('stores the blocks exactly as authored', async () => {
    const payload = await getTestPayload()
    for (const preset of allPresets) {
      const found = await payload.find({ collection: 'presets', depth: 0, limit: 1, where: { name: { equals: preset.name } } })
      expect(found.docs[0].presetBlock).toHaveLength(1)
      expect(found.docs[0].presetBlock[0]).toMatchObject(preset.block)
    }
  })

  it('recreates a deleted designed preset from its preview file and never duplicates', async () => {
    const payload = await getTestPayload()
    const [first] = classicPresets
    const before = (await payload.count({ collection: 'presets' })).totalDocs
    const found = await payload.find({ collection: 'presets', depth: 0, limit: 1, where: { name: { equals: first.name } } })
    const preview = found.docs[0].preview
    await payload.delete({ collection: 'presets', id: found.docs[0].id })
    if (typeof preview === 'string') await payload.delete({ collection: 'media', id: preview })

    await seedPatterns(payload)
    await seedPatterns(payload)

    expect((await payload.count({ collection: 'presets' })).totalDocs).toBe(before)
    const again = await payload.find({ collection: 'presets', depth: 1, limit: 1, where: { name: { equals: first.name } } })
    expect(again.docs[0].preview).toMatchObject({ filename: `preset-${first.slug}.png`, mimeType: 'image/png' })
  })
})

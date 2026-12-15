import { describe, expect, it } from 'vitest'

import { seedAds, slotTypeSeeds } from '@/seedAds'

import { getTestPayload, setupSeed } from '../helpers/payload'

const seed = setupSeed()

describe('ads schema', () => {
  it('seeds slot types and placements once; a second run creates nothing', async () => {
    const payload = await getTestPayload()
    await seedAds(payload)
    const count = async () => [
      (await payload.count({ collection: 'ad-slot-types' })).totalDocs,
      (await payload.count({ collection: 'ad-placements' })).totalDocs,
    ]
    const before = await count()
    expect(before).toEqual([slotTypeSeeds.length, 6])
    await seedAds(payload)
    expect(await count()).toEqual(before)
  })

  it('never overwrites edited placements', async () => {
    const payload = await getTestPayload()
    const [billboard] = (await payload.find({ collection: 'ad-placements', where: { slotIndex: { equals: '1' } } })).docs
    await payload.update({ collection: 'ad-placements', id: billboard.id, data: { title: 'Edited' } })
    await seedAds(payload)
    expect((await payload.findByID({ collection: 'ad-placements', id: billboard.id })).title).toBe('Edited')
  })

  it('does not bring back a slot type an admin deleted', async () => {
    const payload = await getTestPayload()
    const [victim] = (await payload.find({ collection: 'ad-slot-types', where: { name: { equals: 'banner450x450' } } })).docs
    const placements = (await payload.find({ collection: 'ad-placements', limit: 0, depth: 0 })).docs.filter((p) => p.slotType === victim.id)
    expect(placements).toHaveLength(0)
    await payload.delete({ collection: 'ad-slot-types', id: victim.id })
    await seedAds(payload)
    expect((await payload.count({ collection: 'ad-slot-types', where: { name: { equals: 'banner450x450' } } })).totalDocs).toBe(0)
  })

  it('seeds the sidebar placements for posts and archives only', async () => {
    const payload = await getTestPayload()
    const docs = (await payload.find({ collection: 'ad-placements', where: { region: { equals: 'sidebar' } } })).docs
    expect(docs).toHaveLength(2)
    for (const doc of docs) expect([...(doc.pageTypes ?? [])].sort()).toEqual(['author', 'category', 'date', 'post', 'tag'])
  })

  it('keeps ads off by default', async () => {
    const payload = await getTestPayload()
    const settings = await payload.findGlobal({ slug: 'ad-settings' })
    expect(settings.enabled).toBeFalsy()
    expect(settings.gptPath ?? '').toBe('')
  })

  it('rejects a duplicate slotIndex', async () => {
    const payload = await getTestPayload()
    const [slotType] = (await payload.find({ collection: 'ad-slot-types', limit: 1 })).docs
    await expect(
      payload.create({
        collection: 'ad-placements',
        data: { title: 'Dup', slotType: slotType.id, slotIndex: '1', region: 'top' },
      }),
    ).rejects.toThrow()
  })

  it('lets an editor read but not update ad settings', async () => {
    const payload = await getTestPayload()
    // The first user ever created is promoted to administrator, so create the admin first.
    const admin = await seed.loginAs('administrator')
    const editor = await seed.loginAs('editor')
    expect(editor.role).toBe('editor')
    await expect(payload.findGlobal({ slug: 'ad-settings', overrideAccess: false, user: editor })).resolves.toBeTruthy()
    await expect(
      payload.updateGlobal({ slug: 'ad-settings', data: { enabled: true }, overrideAccess: false, user: editor }),
    ).rejects.toThrow()
    await expect(
      payload.updateGlobal({ slug: 'ad-settings', data: { gptPath: '1/x' }, overrideAccess: false, user: admin }),
    ).resolves.toBeTruthy()
    await payload.updateGlobal({ slug: 'ad-settings', data: { gptPath: '' } })
  })

  it('validates inread positions', async () => {
    const payload = await getTestPayload()
    // Int specs share one database and run in no fixed order: put the positions back afterwards, or
    // ads-routes (which expects five in-read slots) fails when it runs after this file.
    const original = (await payload.findGlobal({ slug: 'ad-settings', depth: 0 })).inread?.positions ?? '1, 3, 9, 12, 15'
    try {
      await expect(
        payload.updateGlobal({ slug: 'ad-settings', data: { inread: { positions: '1, x' } } }),
      ).rejects.toThrow()
      await expect(
        payload.updateGlobal({ slug: 'ad-settings', data: { inread: { positions: '1, 3, 9' } } }),
      ).resolves.toBeTruthy()
    } finally {
      await payload.updateGlobal({ slug: 'ad-settings', data: { inread: { positions: original } } })
    }
  })

  it('validates slot type names and slot indexes', async () => {
    const payload = await getTestPayload()
    const [slotType] = (await payload.find({ collection: 'ad-slot-types', limit: 1 })).docs
    const createType = (name: string) => payload.create({ collection: 'ad-slot-types', data: { name } })
    const createPlacement = (slotIndex: string) =>
      payload.create({ collection: 'ad-placements', data: { title: 'V', slotType: slotType.id, slotIndex, region: 'top' } })

    for (const name of ['has space', 'a"b', 'a]b', 'ünï', 'a.b']) await expect(createType(name)).rejects.toThrow()
    const ok = await createType('Custom_type-2')
    await payload.delete({ collection: 'ad-slot-types', id: ok.id })

    for (const index of ['has space', 'a.b', 'a/b', 'inread1', 'inread', 'b-1', 'B-x', 'Inread9']) {
      await expect(createPlacement(index)).rejects.toThrow()
    }
    for (const index of ['7', 'my_slot-1', 'binread', 'b1', 'ad']) {
      const doc = await createPlacement(index)
      await payload.delete({ collection: 'ad-placements', id: doc.id })
    }
  })

  it('validates the Ad slot block slotIndex but allows it to be empty', async () => {
    const payload = await getTestPayload()
    const [slotType] = (await payload.find({ collection: 'ad-slot-types', limit: 1 })).docs
    const make = (slotIndex?: string) =>
      payload.create({
        collection: 'pages',
        data: { title: `Ad block ${Math.random()}`, _status: 'published', layout: [{ blockType: 'adSlot', slotType: slotType.id, slotIndex }] } as never,
      })
    await expect(make('inread3')).rejects.toThrow()
    await expect(make('b-abc')).rejects.toThrow()
    await expect(make('bad id')).rejects.toThrow()
    for (const index of [undefined, '', 'home-mpu']) {
      const page = await make(index)
      await payload.delete({ collection: 'pages', id: page.id })
    }
  })

  it('the seeded values satisfy the validation', async () => {
    const payload = await getTestPayload()
    const placements = (await payload.find({ collection: 'ad-placements', limit: 0, depth: 0 })).docs
    expect(placements.length).toBeGreaterThan(0)
    // An unchanged re-save runs the validators over every seeded value.
    for (const doc of placements) {
      await expect(payload.update({ collection: 'ad-placements', id: doc.id, data: { title: doc.title } })).resolves.toBeTruthy()
    }
    const types = (await payload.find({ collection: 'ad-slot-types', limit: 0, depth: 0 })).docs
    for (const doc of types) {
      await expect(payload.update({ collection: 'ad-slot-types', id: doc.id, data: { role: doc.role } })).resolves.toBeTruthy()
    }
  })

  it('seeds safely when two instances start on an empty database at once', async () => {
    const payload = await getTestPayload()
    for (const collection of ['ad-placements', 'ad-slot-types'] as const) {
      const docs = (await payload.find({ collection, limit: 0, depth: 0 })).docs
      for (const doc of docs) await payload.delete({ collection, id: doc.id })
    }
    await Promise.all([seedAds(payload), seedAds(payload)])
    const names = (await payload.find({ collection: 'ad-slot-types', limit: 0, depth: 0 })).docs.map((doc) => doc.name).sort()
    expect(names).toEqual(slotTypeSeeds.map((seed) => seed.name).sort())
    const indexes = (await payload.find({ collection: 'ad-placements', limit: 0, depth: 0 })).docs.map((doc) => doc.slotIndex).sort()
    expect(indexes).toEqual(['1', '12', '2', '3', '4', '6'])
    await Promise.all([seedAds(payload), seedAds(payload), seedAds(payload)])
    expect((await payload.count({ collection: 'ad-slot-types' })).totalDocs).toBe(slotTypeSeeds.length)
    expect((await payload.count({ collection: 'ad-placements' })).totalDocs).toBe(6)
  })
})

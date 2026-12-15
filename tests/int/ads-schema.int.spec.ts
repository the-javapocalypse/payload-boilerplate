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
    await expect(
      payload.updateGlobal({ slug: 'ad-settings', data: { inread: { positions: '1, x' } } }),
    ).rejects.toThrow()
    await expect(
      payload.updateGlobal({ slug: 'ad-settings', data: { inread: { positions: '1, 3, 9' } } }),
    ).resolves.toBeTruthy()
  })
})

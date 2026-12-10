import '../helpers/nextMocks'

import type { Endpoint, PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { themeAdminEndpoints } from '@/themes/adminEndpoints'

import { getTestPayload, setupSeed } from '../helpers/payload'

// Loosely typed nested document access (the generated types are not needed for these assertions).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any

const seed = setupSeed()

const endpoint = (path: string, method: string) => {
  const found = themeAdminEndpoints.find((e: Endpoint) => e.path === path && e.method === method)
  if (!found) throw new Error(`missing endpoint ${method} ${path}`)
  return found
}

async function call(path: string, method: 'get' | 'post', user: unknown, opts: { body?: unknown; query?: string; rawBody?: string } = {}) {
  const payload = await getTestPayload()
  const req = {
    json: async () => {
      if (opts.rawBody !== undefined) return JSON.parse(opts.rawBody)
      return opts.body
    },
    payload,
    url: `http://localhost/api${path}${opts.query ?? ''}`,
    user,
  } as unknown as PayloadRequest
  return endpoint(path, method).handler(req)
}

let activeBefore: string | null | undefined

beforeAll(async () => {
  const payload = await getTestPayload()
  activeBefore = (await payload.findGlobal({ slug: 'themes', depth: 0 })).activeTheme
  // The very first user of a fresh DB becomes the administrator whatever role it asks for.
  await seed.loginAs('administrator')
})

afterAll(async () => {
  const payload = await getTestPayload()
  if (activeBefore) {
    await payload.updateGlobal({ slug: 'themes', data: { activeTheme: activeBefore as never }, overrideAccess: true })
  }
})

describe('themes admin endpoints: access control', () => {
  it.each([
    ['/themes-admin/activate', 'post'],
    ['/themes-admin/preview', 'get'],
    ['/themes-admin/apply-appearance', 'post'],
  ] as const)('%s rejects anonymous visitors and non-administrators with 403', async (path, method) => {
    const anon = await call(path, method, null, { body: { theme: 'ooo' }, query: '?theme=ooo' })
    expect(anon.status).toBe(403)
    expect(await anon.json()).toEqual({ error: 'Only administrators can manage themes.' })
    for (const role of ['editor', 'author', 'contributor'] as const) {
      const user = await seed.loginAs(role)
      const res = await call(path, method, user, { body: { theme: 'ooo' }, query: '?theme=ooo' })
      expect(res.status).toBe(403)
    }
  })
})

describe('POST /themes-admin/activate', () => {
  it('sets the active theme for an administrator', async () => {
    const admin = await seed.loginAs('administrator')
    const res = await call('/themes-admin/activate', 'post', admin, { body: { theme: 'magazine' } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ activeTheme: 'magazine' })
    const payload = await getTestPayload()
    expect((await payload.findGlobal({ slug: 'themes', depth: 0 })).activeTheme).toBe('magazine')
  })

  it.each([
    ['unknown slug', { theme: 'nope' }],
    ['prototype key', { theme: 'toString' }],
    ['non-string', { theme: 5 }],
    ['missing field', {}],
    ['no body', undefined],
  ])('rejects %s with 400 and leaves the theme alone', async (_label, body) => {
    const admin = await seed.loginAs('administrator')
    const payload = await getTestPayload()
    const before = (await payload.findGlobal({ slug: 'themes', depth: 0 })).activeTheme
    const res = await call('/themes-admin/activate', 'post', admin, { body })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Unknown theme.' })
    expect((await payload.findGlobal({ slug: 'themes', depth: 0 })).activeTheme).toBe(before)
  })

  it('rejects a body that is not valid JSON with 400', async () => {
    const admin = await seed.loginAs('administrator')
    const res = await call('/themes-admin/activate', 'post', admin, { rawBody: '{oops' })
    expect(res.status).toBe(400)
  })
})

describe('GET /themes-admin/preview', () => {
  it('redirects to the preview route with the chosen theme', async () => {
    const admin = await seed.loginAs('administrator')
    const res = await call('/themes-admin/preview', 'get', admin, { query: '?theme=ooo' })
    expect(res.status).toBe(302)
    expect(res.headers.get('Location')).toBe('/next/preview?path=%2F&theme=ooo')
  })

  it.each(['', '?theme=', '?theme=nope', '?theme=constructor'])('rejects %j with 400', async (query) => {
    const admin = await seed.loginAs('administrator')
    const res = await call('/themes-admin/preview', 'get', admin, { query })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Unknown theme.' })
  })
})

describe('POST /themes-admin/apply-appearance', () => {
  it('rejects an unknown theme with 400', async () => {
    const admin = await seed.loginAs('administrator')
    const res = await call('/themes-admin/apply-appearance', 'post', admin, { body: { theme: 'nope' } })
    expect(res.status).toBe(400)
  })

  it('answers with nothing applied for a theme without recommended appearance', async () => {
    const admin = await seed.loginAs('administrator')
    const res = await call('/themes-admin/apply-appearance', 'post', admin, { body: { theme: 'base' } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ applied: [] })
  })

  it('applies the recommended appearance once and never overwrites an editor choice (real config)', async () => {
    const admin = await seed.loginAs('administrator')
    const payload = await getTestPayload()
    const read = async () => (await payload.findGlobal({ slug: 'appearance-settings' as never, depth: 0 })) as unknown as Record<string, Json>
    const prior = await read()
    const { createdAt: _c, globalType: _g, id: _i, updatedAt: _u, ...priorData } = prior
    try {
      const chosen = '#ABCDEF'
      await payload.updateGlobal({
        data: { themeConfiguration: { ...prior.themeConfiguration, lightMode: { ...prior.themeConfiguration?.lightMode, accent: chosen } } } as never,
        overrideAccess: true,
        slug: 'appearance-settings' as never,
      })

      const first = await call('/themes-admin/apply-appearance', 'post', admin, { body: { theme: 'ooo' } })
      expect(first.status).toBe(200)
      const { applied } = (await first.json()) as { applied: string[] }
      expect(applied.length).toBeGreaterThan(0)
      expect(applied).not.toContain('themeConfiguration.lightMode.accent')
      const after = await read()
      expect(after.themeConfiguration.lightMode.accent).toBe(chosen)
      expect(after.themeConfiguration.typography.headingFont).toBe('Playfair Display')
      expect(after.themeConfiguration.componentStyles.footerStyle).toBe('dark')

      const second = await call('/themes-admin/apply-appearance', 'post', admin, { body: { theme: 'ooo' } })
      expect(await second.json()).toEqual({ applied: [] })
    } finally {
      await payload.updateGlobal({ data: priorData as never, overrideAccess: true, slug: 'appearance-settings' as never })
    }
  })
})

/** Merge-logic branches through a stubbed payload exposing the global API (in-memory document). */
describe('POST /themes-admin/apply-appearance (merge logic, stubbed global)', () => {
  async function run(theme: string, stored: Record<string, unknown> | null) {
    const real = await getTestPayload()
    const globalConfig = real.globals.config.find((g) => g.slug === 'appearance-settings')
    let doc: Record<string, unknown> | null = stored
      ? { createdAt: 'c', globalType: 'appearance-settings', id: 7, updatedAt: 'u', ...stored }
      : null
    const writes: Record<string, unknown>[] = []
    const fake = {
      findGlobal: async () => doc,
      globals: { config: [globalConfig] },
      updateGlobal: async ({ data }: { data: Record<string, unknown> }) => {
        writes.push(data)
        doc = { ...doc, ...data }
        return doc
      },
    }
    const admin = await seed.loginAs('administrator')
    const req = { json: async () => ({ theme }), payload: fake, url: 'http://localhost/x', user: admin } as unknown as PayloadRequest
    const res = await endpoint('/themes-admin/apply-appearance', 'post').handler(req)
    return { applied: ((await res.json()) as { applied: string[] }).applied, doc: () => doc as Record<string, Json> | null, writes }
  }

  it('applies everything to an empty document', async () => {
    const r = await run('magazine', null)
    expect(r.applied).toContain('themeConfiguration.typography.headingFont')
    expect(r.writes).toHaveLength(1)
    expect(r.doc()!.themeConfiguration.typography.headingFont).toBe('Playfair Display')
    expect(r.doc()!.themeConfiguration.borderRadius).toBe('none')
  })

  it('keeps editor choices and unrelated values, and never writes meta fields back', async () => {
    const r = await run('ooo', {
      themeConfiguration: { lightMode: { accent: '#ABCDEF' }, typography: { headingFont: 'Lora' }, unrelated: 'keep' },
    })
    expect(r.writes).toHaveLength(1)
    expect(r.applied).not.toContain('themeConfiguration.lightMode.accent')
    expect(r.applied).not.toContain('themeConfiguration.typography.headingFont')
    expect(r.applied).toContain('themeConfiguration.componentStyles.footerStyle')
    const doc = r.doc()!
    expect(doc.themeConfiguration.lightMode.accent).toBe('#ABCDEF')
    expect(doc.themeConfiguration.typography.headingFont).toBe('Lora')
    expect(doc.themeConfiguration.unrelated).toBe('keep')
    expect(doc.themeConfiguration.componentStyles.footerStyle).toBe('dark')
    for (const meta of ['createdAt', 'id', 'updatedAt', 'globalType']) expect(Object.keys(r.writes[0])).not.toContain(meta)
  })

  it('writes nothing when every recommended value is already stored', async () => {
    const first = await run('twentyfive', null)
    const again = await run('twentyfive', { themeConfiguration: first.doc()!.themeConfiguration })
    expect(again.applied).toEqual([])
    expect(again.writes).toEqual([])
  })
})

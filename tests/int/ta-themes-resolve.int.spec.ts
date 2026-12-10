import '../helpers/nextMocks'

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { getActiveTheme, THEME_PREVIEW_COOKIE } from '@/themes/resolve'
import { themes } from '@/themes/registry.generated'

import { resetNextMocks, setCookies, setDraftMode } from '../helpers/nextMocks'
import { getTestPayload } from '../helpers/payload'

let original: string | null | undefined

async function setActive(slug: string) {
  const payload = await getTestPayload()
  await payload.updateGlobal({ slug: 'themes', data: { activeTheme: slug as never }, overrideAccess: true })
}

beforeAll(async () => {
  const payload = await getTestPayload()
  original = (await payload.findGlobal({ slug: 'themes', depth: 0 })).activeTheme
})

afterAll(async () => {
  if (original) await setActive(original)
})

beforeEach(resetNextMocks)

describe('getActiveTheme', () => {
  it('resolves the stored active theme with its parent chain', async () => {
    await setActive('ooo')
    const theme = await getActiveTheme()
    expect(theme.slug).toBe('ooo')
    expect(theme.chain.map((t) => t.slug)).toEqual(['ooo', 'base'])
    expect(theme.Layout).toBe(themes.ooo.Layout)
  })

  it('ignores the preview cookie outside draft mode', async () => {
    await setActive('magazine')
    setCookies({ [THEME_PREVIEW_COOKIE]: 'ooo' })
    expect((await getActiveTheme()).slug).toBe('magazine')
  })

  it('honours the preview cookie in draft mode', async () => {
    await setActive('magazine')
    setDraftMode(true)
    setCookies({ [THEME_PREVIEW_COOKIE]: 'ooo' })
    expect((await getActiveTheme()).slug).toBe('ooo')
  })

  it('reads the global fresh in draft mode when the cookie is missing or not installed', async () => {
    await setActive('twentyfive')
    setDraftMode(true)
    expect((await getActiveTheme()).slug).toBe('twentyfive')
    setCookies({ [THEME_PREVIEW_COOKIE]: 'not-a-theme' })
    expect((await getActiveTheme()).slug).toBe('twentyfive')
  })

  it('falls back to the default theme when the global cannot be read', async () => {
    const payload = await getTestPayload()
    const spy = vi.spyOn(payload, 'findGlobal').mockRejectedValue(new Error('no table'))
    try {
      setDraftMode(true)
      expect((await getActiveTheme()).slug).toBe('twentyfive')
    } finally {
      spy.mockRestore()
    }
  })

  it('keeps the default for an unset value and uses base for a stored slug that is gone', async () => {
    const payload = await getTestPayload()
    const spy = vi.spyOn(payload, 'findGlobal')
    try {
      setDraftMode(true)
      spy.mockResolvedValueOnce({ activeTheme: null } as never)
      expect((await getActiveTheme()).slug).toBe('twentyfive')
      spy.mockResolvedValueOnce({ activeTheme: 'uninstalled' } as never)
      expect((await getActiveTheme()).slug).toBe('base')
    } finally {
      spy.mockRestore()
    }
  })
})

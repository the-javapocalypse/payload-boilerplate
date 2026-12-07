import { describe, expect, it } from 'vitest'

import { extractIframeSrc, linkFallback, matchProvider, resolveEmbedWith, EMBED_PROVIDERS } from '@/utilities/embed'
import { canRenderReusable, MAX_REUSABLE_DEPTH } from '@/utilities/reusable'

const youtube = EMBED_PROVIDERS.find((p) => p.name === 'YouTube')!
const vimeo = EMBED_PROVIDERS.find((p) => p.name === 'Vimeo')!

describe('matchProvider', () => {
  it('matches allowlisted providers', () => {
    expect(matchProvider('https://www.youtube.com/watch?v=abc')?.provider.name).toBe('YouTube')
    expect(matchProvider('https://youtu.be/abc')?.provider.name).toBe('YouTube')
    expect(matchProvider('https://vimeo.com/123')?.provider.name).toBe('Vimeo')
    expect(matchProvider('https://open.spotify.com/track/1')?.provider.name).toBe('Spotify')
    expect(matchProvider('https://soundcloud.com/a/b')?.provider.name).toBe('SoundCloud')
    expect(matchProvider('https://codepen.io/a/pen/b')?.provider.name).toBe('CodePen')
    expect(matchProvider('https://x.com/a/status/1')?.provider.name).toBe('X')
  })

  it('rejects other hosts, lookalikes, odd schemes and credentials', () => {
    expect(matchProvider('https://evil.com/watch')).toBeNull()
    expect(matchProvider('https://youtube.com.evil.com/watch')).toBeNull()
    expect(matchProvider('https://evilyoutube.com/watch')).toBeNull()
    expect(matchProvider('javascript:alert(1)')).toBeNull()
    expect(matchProvider('data:text/html,<script>1</script>')).toBeNull()
    expect(matchProvider('https://user:pw@www.youtube.com/watch')).toBeNull()
    expect(matchProvider('')).toBeNull()
    expect(matchProvider(null)).toBeNull()
  })
})

describe('extractIframeSrc', () => {
  it('rebuilds a YouTube embed on the no-cookie host', () => {
    const html =
      '<iframe width="200" height="113" src="https://www.youtube.com/embed/abc?feature=oembed" frameborder="0" allow="autoplay" allowfullscreen title="x"></iframe>'
    expect(extractIframeSrc(html, youtube)).toBe('https://www.youtube-nocookie.com/embed/abc?feature=oembed')
  })

  it('accepts protocol-relative provider URLs and decodes &amp;', () => {
    const html = '<iframe src="//player.vimeo.com/video/1?h=a&amp;dnt=1"></iframe>'
    expect(extractIframeSrc(html, vimeo)).toBe('https://player.vimeo.com/video/1?h=a&dnt=1')
  })

  it('rejects an iframe on a foreign host', () => {
    expect(extractIframeSrc('<iframe src="https://evil.com"></iframe>', youtube)).toBeNull()
    expect(extractIframeSrc('<iframe src="https://www.youtube.com.evil.com/embed/a"></iframe>', youtube)).toBeNull()
    expect(extractIframeSrc('<iframe src="https://evil.com/embed/"></iframe>', youtube)).toBeNull()
  })

  it('rejects javascript:, data: and http: sources', () => {
    expect(extractIframeSrc('<iframe src="javascript:alert(1)"></iframe>', youtube)).toBeNull()
    expect(extractIframeSrc('<iframe src="data:text/html,hi"></iframe>', youtube)).toBeNull()
    expect(extractIframeSrc('<iframe src="http://www.youtube.com/embed/a"></iframe>', youtube)).toBeNull()
  })

  it('rejects a path outside the provider embed path', () => {
    expect(extractIframeSrc('<iframe src="https://www.youtube.com/watch?v=a"></iframe>', youtube)).toBeNull()
  })

  it('rejects scripts, extra elements, trailing text and multiple iframes', () => {
    const ok = '<iframe src="https://www.youtube.com/embed/a"></iframe>'
    expect(extractIframeSrc(`${ok}<script>alert(1)</script>`, youtube)).toBeNull()
    expect(extractIframeSrc(`<div onclick="x()">${ok}</div>`, youtube)).toBeNull()
    expect(extractIframeSrc(`${ok}<img src=x onerror=alert(1)>`, youtube)).toBeNull()
    expect(extractIframeSrc(`${ok}${ok}`, youtube)).toBeNull()
    expect(extractIframeSrc(`${ok} hello`, youtube)).toBeNull()
    expect(extractIframeSrc('<blockquote class="twitter-tweet"></blockquote>', youtube)).toBeNull()
    expect(extractIframeSrc(null, youtube)).toBeNull()
  })

  it('drops attacker-controlled attributes from the output', () => {
    const html =
      '<iframe src="https://www.youtube.com/embed/a" onload="alert(1)" srcdoc="x" sandbox=""></iframe>'
    const src = extractIframeSrc(html, youtube)
    expect(src).toBe('https://www.youtube-nocookie.com/embed/a')
    expect(src).not.toMatch(/onload|srcdoc|script/)
  })
})

describe('resolveEmbedWith', () => {
  it('returns a sanitised iframe for an allowlisted provider', async () => {
    const result = await resolveEmbedWith('https://youtu.be/abc', async () => ({
      height: 113,
      html: '<iframe src="https://www.youtube.com/embed/abc?feature=oembed" onload="x()"></iframe>',
      title: 'A video',
    }))
    expect(result).toMatchObject({
      kind: 'iframe',
      src: 'https://www.youtube-nocookie.com/embed/abc?feature=oembed',
      title: 'A video',
    })
  })

  it('falls back to a link card when the provider returns hostile HTML', async () => {
    const result = await resolveEmbedWith('https://vimeo.com/1', async () => ({
      html: '<iframe src="https://evil.com"></iframe>',
    }))
    expect(result?.kind).toBe('link')
  })

  it('never calls out for a non-allowlisted URL', async () => {
    let called = false
    const result = await resolveEmbedWith('https://evil.com/x', async () => {
      called = true
      return {}
    })
    expect(called).toBe(false)
    expect(result).toMatchObject({ kind: 'link', url: 'https://evil.com/x' })
  })

  it('gives X a link card without fetching, and nothing for javascript: URLs', async () => {
    let called = false
    const x = await resolveEmbedWith('https://x.com/a/status/1', async () => {
      called = true
      return {}
    })
    expect(called).toBe(false)
    expect(x?.kind).toBe('link')
    expect(await resolveEmbedWith('javascript:alert(1)', async () => ({}))).toBeNull()
    expect(linkFallback('javascript:alert(1)')).toBeNull()
  })

  it('propagates fetch failures so the cache does not store them', async () => {
    await expect(
      resolveEmbedWith('https://vimeo.com/1', async () => {
        throw new Error('down')
      }),
    ).rejects.toThrow('down')
  })
})

describe('reusable recursion guard', () => {
  it('renders at depth 0 and 1 but stops at the limit', () => {
    expect(MAX_REUSABLE_DEPTH).toBe(2)
    expect(canRenderReusable(undefined)).toBe(true)
    expect(canRenderReusable(0)).toBe(true)
    expect(canRenderReusable(1)).toBe(true)
    expect(canRenderReusable(2)).toBe(false)
    expect(canRenderReusable(5)).toBe(false)
  })
})

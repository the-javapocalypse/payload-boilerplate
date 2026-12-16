import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { extractImageUrls, htmlToLexical, htmlToText, makeExcerpt, sanitizeFeedHtml } from '@/feeds/html'
import { parseFeedText } from '@/feeds/parse'

const fixture = (name: string) => readFileSync(path.join(__dirname, '../fixtures/feeds', name), 'utf8')

describe('sanitizeFeedHtml', () => {
  it('strips scripts, iframes, styles, handlers, images and javascript: links from the malicious fixture', () => {
    const item = parseFeedText(fixture('malicious.xml')).items[0]
    const clean = sanitizeFeedHtml(item.contentHtml, item.link)
    expect(clean).not.toMatch(/<script|<iframe|<style|<img|onclick|onerror|onmouseover|javascript:/i)
    expect(clean).not.toContain('alert(')
    expect(clean).not.toContain('display:none')
    expect(clean).toContain('Safe text')
    expect(clean).toContain('bad link')
    expect(clean).toContain('<a href="https://good.example.test/x" rel="noopener nofollow">good link</a>')
    expect(clean).toContain('<p>After</p>')
  })

  it('absolutises relative links and adds rel to every link', () => {
    const clean = sanitizeFeedHtml('<p><a href="/rel?x=1">r</a> <a href="https://a.test/">a</a></p>', 'https://example.test/post/1')
    expect(clean).toContain('href="https://example.test/rel?x=1"')
    expect((clean.match(/rel="noopener nofollow"/g) ?? []).length).toBe(2)
  })

  it('keeps headings, lists, quotes and code; drops unknown tags but keeps their text', () => {
    const clean = sanitizeFeedHtml('<h2>H</h2><ul><li>a</li></ul><blockquote>q</blockquote><pre><code>c</code></pre><custom>kept</custom><table><tr><td>cell</td></tr></table>')
    expect(clean).toContain('<h2>H</h2>')
    expect(clean).toContain('<ul><li>a</li></ul>')
    expect(clean).toContain('<blockquote>q</blockquote>')
    expect(clean).toContain('<pre><code>c</code></pre>')
    expect(clean).toContain('kept')
    expect(clean).not.toContain('<table')
  })
})

describe('html helpers', () => {
  it('extractImageUrls resolves, dedupes and ignores non-http', () => {
    const html = '<img src="/a.png"><img src="/a.png"><img src="data:image/png;base64,AAAA"><img srcset="https://x.test/s.png 2x, https://x.test/t.png 1x">'
    expect(extractImageUrls(html, 'https://example.test/p')).toEqual(['https://example.test/a.png', 'https://x.test/s.png'])
  })
  it('htmlToText and makeExcerpt give plain text', () => {
    expect(htmlToText('<p>Tom &amp; <b>Jerry</b></p><script>x()</script>')).toBe('Tom & Jerry')
    expect(makeExcerpt('<p>short</p>', 100)).toBe('short')
  })
})

describe('htmlToLexical', () => {
  it('produces a Lexical root with paragraph, heading, list and link nodes', async () => {
    const html = sanitizeFeedHtml('<h2>Title</h2><p>Hello <strong>bold</strong> <a href="https://a.test/">link</a></p><ul><li>one</li><li>two</li></ul>')
    const state = (await htmlToLexical(html, await config)) as unknown as { root: { children: Array<{ children?: unknown[]; tag?: string; type: string }>; type: string } }
    expect(state.root.type).toBe('root')
    const types = state.root.children.map((child) => child.type)
    expect(types).toEqual(['heading', 'paragraph', 'list'])
    expect(state.root.children[0].tag).toBe('h2')
    const paragraph = JSON.stringify(state.root.children[1])
    expect(paragraph).toContain('"type":"link"')
    expect(paragraph).toContain('Hello ')
  })
})

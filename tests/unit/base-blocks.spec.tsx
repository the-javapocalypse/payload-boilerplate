import '../helpers/nextMocks'

import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const resolveEmbed = vi.hoisted(() => vi.fn())
const loadReusablePattern = vi.hoisted(() => vi.fn())

vi.mock('@/frontend/embed', () => ({ resolveEmbed }))
vi.mock('payload', async (orig) => ({ ...((await orig()) as object), getPayload: vi.fn(async () => ({ fake: true })) }))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('@/utilities/reusable', async (orig) => ({ ...((await orig()) as object), loadReusablePattern }))
vi.mock('@/frontend/forms/FormBlockServer', () => ({
  FormBlockServer: (p: { form: unknown; intro?: string | null; path: string }) => (
    <div data-testid="form" data-form={JSON.stringify(p.form)} data-intro={p.intro ?? ''} data-path={p.path} />
  ),
}))

import { RenderLayout } from '@/frontend/RenderLayout'
import { ArticleBody } from '@/themes/base/ArticleBody'
import { baseBlocks } from '@/themes/base/blocks'
import { EmbedView } from '@/themes/base/blocks/Embed'
import { ReusableView } from '@/themes/base/blocks/ReusableBlock'

import { resetNextMocks, setDraftMode } from '../helpers/nextMocks'
import { lexical, paragraph, text } from '../helpers/base'
import { parseHtml, renderHtml, renderServer } from '../helpers/render'

beforeEach(() => {
  resolveEmbed.mockReset()
  loadReusablePattern.mockReset()
  resetNextMocks()
})

const media = (over: Record<string, unknown> = {}) => ({
  alt: 'Alt',
  height: 100,
  id: 1,
  sizes: {},
  url: '/m.png',
  width: 200,
  ...over,
})

const layoutHtml = (layout: unknown[]) =>
  renderServer(RenderLayout as never, { blocks: baseBlocks, layout } as never)
const doc = (html: string) => parseHtml(html)
// Async block renderers sit under the sync BlockView wrapper, so call them directly.
const blockHtml = (type: keyof typeof baseBlocks, block: unknown, extra: Record<string, unknown> = {}) =>
  renderServer(baseBlocks[type] as never, { block: { blockType: type, ...(block as object) }, blocks: baseBlocks, dropCap: false, index: 0, path: 'layout.0', ...extra } as never)

describe('ArticleBody', () => {
  const html = (data: unknown, dropCap?: boolean) => renderHtml(<ArticleBody data={data as never} dropCap={dropCap} />)

  it('wraps the first word of the first paragraph in a drop cap', () => {
    const out = html(lexical(paragraph(text('Hello brave world')), paragraph(text('Second'))))
    const d = doc(out)
    expect(d.querySelector('.article-body')).not.toBeNull()
    expect(d.querySelector('p .drop')?.textContent).toBe('Hello')
    expect(d.querySelectorAll('.drop')).toHaveLength(1)
    expect(d.querySelector('p')?.textContent).toBe('Hello brave world')
  })

  it('handles a single-word paragraph (no tail)', () => {
    const d = doc(html(lexical(paragraph(text('Word')))))
    expect(d.querySelector('.drop')?.textContent).toBe('Word')
    expect(d.querySelector('p')?.textContent).toBe('Word')
  })

  it('keeps following inline nodes after the drop-cap word', () => {
    const d = doc(html(lexical(paragraph(text('Hi'), text(' there')))))
    expect(d.querySelector('.drop')?.textContent).toBe('Hi')
    expect(d.querySelector('p')?.textContent).toBe('Hi there')
  })

  it('skips paragraphs that cannot take a drop cap and picks the next one', () => {
    const d = doc(
      html(lexical(paragraph(), paragraph(text(' leading space')), paragraph({ type: 'linebreak', version: 1 }), paragraph(text('Real start')))),
    )
    expect(d.querySelectorAll('.drop')).toHaveLength(1)
    expect(d.querySelector('.drop')?.textContent).toBe('Real')
  })

  it('does nothing when dropCap is false', () => {
    const d = doc(html(lexical(paragraph(text('Plain text'))), false))
    expect(d.querySelector('.drop')).toBeNull()
    expect(d.querySelector('p')?.textContent).toBe('Plain text')
  })

  it('does nothing when no paragraph qualifies', () => {
    const d = doc(html(lexical(paragraph())))
    expect(d.querySelector('.drop')).toBeNull()
  })

  it('finds a paragraph nested in another node', () => {
    const quote = { children: [paragraph(text('Nested one'))], direction: 'ltr', format: '', indent: 0, type: 'quote', version: 1 }
    const d = doc(html(lexical(quote)))
    expect(d.querySelector('.drop')?.textContent).toBe('Nested')
  })
})

describe('text, image, pullQuote, callout, twoColumns blocks', () => {
  it('text: renders body with drop cap only for the first text block, and nothing when empty', async () => {
    const t = (n: string) => ({ blockType: 'text', content: lexical(paragraph(text(`${n} words`))), id: n })
    const d = doc(await layoutHtml([t('One'), t('Two'), { blockType: 'text', content: null, id: 'e' }]))
    expect(d.querySelectorAll('.block-text')).toHaveLength(3)
    expect(d.querySelectorAll('.drop')).toHaveLength(1)
    expect(d.querySelector('.drop')?.textContent).toBe('One')
    expect(d.querySelectorAll('.block-text')[2].querySelector('.article-body')).toBeNull()
  })

  it('image: figure with width class, img hooks and caption', async () => {
    const d = doc(await layoutHtml([{ blockType: 'image', caption: 'Cap', id: 'i', image: media(), width: 'wide' }]))
    expect(d.querySelector('figure.block-image--wide')).not.toBeNull()
    const img = d.querySelector('img')!
    expect(img.getAttribute('src')).toBe('/m.png')
    expect(img.getAttribute('alt')).toBe('Alt')
    expect(img.hasAttribute('data-img')).toBe(true)
    expect(img.getAttribute('loading')).toBe('lazy')
    expect(img.getAttribute('width')).toBe('200')
    expect(d.querySelector('figcaption')?.textContent).toBe('Cap')
  })

  it('image: placeholder, default width and no caption when unresolved', async () => {
    const d = doc(await layoutHtml([{ blockType: 'image', id: 'i', image: 5 }]))
    expect(d.querySelector('figure.block-image--content')).not.toBeNull()
    expect(d.querySelector('.media-empty')?.textContent).toBe('Image')
    expect(d.querySelector('figcaption')).toBeNull()
    expect(d.querySelector('img')).toBeNull()
  })

  it('image: empty alt when the media has none', async () => {
    const d = doc(await layoutHtml([{ blockType: 'image', id: 'i', image: media({ alt: '' }) }]))
    expect(d.querySelector('img')?.getAttribute('alt')).toBe('')
  })

  it('pullQuote: quote with and without attribution', async () => {
    const d = doc(
      await layoutHtml([
        { attribution: 'Someone', blockType: 'pullQuote', id: 'a', quote: 'Q1' },
        { blockType: 'pullQuote', id: 'b', quote: 'Q2' },
      ]),
    )
    const quotes = d.querySelectorAll('blockquote.pull-quote')
    expect(quotes[0].querySelector('footer')?.textContent).toBe('Someone')
    expect(quotes[1].querySelector('footer')).toBeNull()
    expect(quotes[1].querySelector('p')?.textContent).toBe('Q2')
  })

  it('callout: card hook with optional title and text', async () => {
    const d = doc(
      await layoutHtml([
        { blockType: 'callout', id: 'a', text: 'Body', title: 'Title' },
        { blockType: 'callout', id: 'b' },
      ]),
    )
    const [full, empty] = [...d.querySelectorAll('aside.callout')]
    expect(full.hasAttribute('data-card')).toBe(true)
    expect(full.querySelector('h2')?.textContent).toBe('Title')
    expect(full.querySelector('p')?.textContent).toBe('Body')
    expect(empty.children).toHaveLength(0)
  })

  it('twoColumns: renders both columns', async () => {
    const d = doc(await layoutHtml([{ blockType: 'twoColumns', id: 't', left: 'L', right: 'R' }]))
    expect([...d.querySelectorAll('.two-columns > div')].map((n) => n.textContent)).toEqual(['L', 'R'])
  })
})

describe('gallery, intro, coverBanner, callToAction, formBlock', () => {
  it('gallery: heading, paragraph, button and images with captions and placeholders', async () => {
    const d = doc(
      await layoutHtml([
        {
          blockType: 'gallery',
          buttonText: 'See all',
          buttonUrl: '/all',
          heading: 'Gal',
          id: 'g',
          images: [
            { caption: 'C1', id: 'x', image: media({ sizes: { medium: { height: 5, url: '/med.png', width: 9 } } }) },
            { image: 3 },
          ],
          paragraph: 'Para',
        },
      ]),
    )
    expect(d.querySelector('.gallery h2')?.textContent).toBe('Gal')
    expect(d.querySelector('.gallery > p')?.textContent).toBe('Para')
    const btn = d.querySelector('a.block-button')!
    expect(btn.getAttribute('href')).toBe('/all')
    expect(btn.hasAttribute('data-btn')).toBe(true)
    expect(d.querySelector('.gallery-grid img')?.getAttribute('src')).toBe('/med.png')
    expect(d.querySelectorAll('.gallery-grid figure')).toHaveLength(2)
    expect(d.querySelectorAll('.gallery-grid figcaption')).toHaveLength(1)
    expect(d.querySelector('.gallery-grid .media-empty')).not.toBeNull()
  })

  it('gallery: minimal block renders an empty grid and a text-only button without url as a span', async () => {
    const d = doc(await layoutHtml([{ blockType: 'gallery', buttonText: 'Soon', id: 'g' }]))
    expect(d.querySelector('.gallery-grid')?.children).toHaveLength(0)
    const btn = d.querySelector('.block-button')!
    expect(btn.tagName).toBe('SPAN')
    expect(btn.textContent).toBe('Soon')
    expect(d.querySelector('.gallery h2')).toBeNull()
  })

  it('intro: heading, standfirst and image or placeholder', async () => {
    const d = doc(
      await layoutHtml([
        { blockType: 'intro', heading: 'Hi', id: 'a', image: media(), standfirst: 'Stand' },
        { blockType: 'intro', id: 'b' },
      ]),
    )
    const [a, b] = [...d.querySelectorAll('.intro-block')]
    expect(a.querySelector('h2')?.textContent).toBe('Hi')
    expect(a.querySelector('p')?.textContent).toBe('Stand')
    expect(a.querySelector('img')).not.toBeNull()
    expect(b.querySelector('h2')).toBeNull()
    expect(b.querySelector('p')).toBeNull()
    expect(b.querySelector('.media-empty')).not.toBeNull()
  })

  it('coverBanner: image variant vs placeholder variant, with button', async () => {
    const d = doc(
      await layoutHtml([
        { blockType: 'coverBanner', buttonText: 'Go', buttonUrl: '/go', heading: 'Cover', id: 'a', image: media() },
        { blockType: 'coverBanner', id: 'b' },
      ]),
    )
    const [a, b] = [...d.querySelectorAll('.cover-banner')]
    expect(a.classList.contains('cover-banner--image')).toBe(true)
    expect(a.querySelector('img[data-img]')?.getAttribute('src')).toBe('/m.png')
    expect(a.querySelector('.cover-copy h2')?.textContent).toBe('Cover')
    expect(a.querySelector('a.block-button')?.getAttribute('href')).toBe('/go')
    expect(b.classList.contains('cover-banner--image')).toBe(false)
    expect(b.querySelector('.media-empty')?.textContent).toBe('Cover image')
    expect(b.querySelector('.block-button')).toBeNull()
  })

  it('callToAction: heading, paragraph and button; omitted pieces are absent', async () => {
    const d = doc(
      await layoutHtml([
        { blockType: 'callToAction', buttonText: 'Join', buttonUrl: '/join', heading: 'H', id: 'a', paragraph: 'P' },
        { blockType: 'callToAction', id: 'b' },
      ]),
    )
    const [a, b] = [...d.querySelectorAll('section.cta')]
    expect(a.querySelector('h2')?.textContent).toBe('H')
    expect(a.querySelector('p')?.textContent).toBe('P')
    expect(a.querySelector('a')?.textContent).toBe('Join')
    expect(b.children).toHaveLength(0)
  })

  it('formBlock: hands the form, intro and inline-editor path to the form server component', async () => {
    const d = doc(await layoutHtml([{ blockType: 'formBlock', form: 7, id: 'f', intro: 'Hello' }]))
    const el = d.querySelector('[data-testid="form"]')!
    expect(el.getAttribute('data-form')).toBe('7')
    expect(el.getAttribute('data-intro')).toBe('Hello')
    expect(el.getAttribute('data-path')).toBe('layout.0')
  })
})

describe('html block', () => {
  it('outputs the stored HTML unfiltered, or nothing when empty', async () => {
    const d = doc(
      await layoutHtml([
        { blockType: 'html', code: '<b id="raw">bold</b>', id: 'a' },
        { blockType: 'html', code: '', id: 'b' },
      ]),
    )
    expect(d.querySelector('.block-html #raw')?.textContent).toBe('bold')
    expect(d.querySelectorAll('div.block-html')).toHaveLength(1)
  })
})

describe('embed block', () => {
  it('renders nothing when the url does not resolve', async () => {
    resolveEmbed.mockResolvedValue(null)
    const d = doc(await blockHtml('embed', { url: 'nope' }))
    expect(d.querySelector('.block-embed')).toBeNull()
    expect(resolveEmbed).toHaveBeenCalledWith('nope')
  })

  it('renders the resolved iframe embed with the aspect class and caption', async () => {
    resolveEmbed.mockResolvedValue({ height: null, kind: 'iframe', providerName: 'YT', src: 'https://www.youtube-nocookie.com/embed/x', title: 'Vid' })
    const d = doc(await blockHtml('embed', { aspect: '4:3', caption: 'Cap', url: 'https://youtu.be/x' }))
    expect(d.querySelector('figure.block-embed--4x3')).not.toBeNull()
    expect(d.querySelector('iframe')?.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/x')
    expect(d.querySelector('figcaption')?.textContent).toBe('Cap')
  })
})

describe('EmbedView', () => {
  const iframe = { height: null, kind: 'iframe', providerName: 'P', src: 'https://e.test/x', title: 'T' } as never
  const linkEmbed = { kind: 'link', providerName: null, title: 'Site', url: 'https://s.test/' } as never

  it('renders a link card with safe rel and an optional caption', () => {
    const d = doc(renderHtml(<EmbedView caption="C" captionPath="layout.0.caption" embed={linkEmbed} />))
    const a = d.querySelector('a.embed-card')!
    expect(a.getAttribute('rel')).toBe('noopener noreferrer nofollow')
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.hasAttribute('data-card')).toBe(true)
    expect(d.querySelector('.embed-card-title')?.textContent).toBe('Site')
    expect(d.querySelector('figcaption')?.textContent).toBe('C')
    expect(doc(renderHtml(<EmbedView embed={linkEmbed} />)).querySelector('figcaption')).toBeNull()
  })

  it('iframe: sandbox attributes, default 16:9 and known ratios', () => {
    const d = doc(renderHtml(<EmbedView embed={iframe} />))
    const f = d.querySelector('iframe')!
    expect(f.getAttribute('sandbox')).toContain('allow-scripts')
    expect(f.getAttribute('loading')).toBe('lazy')
    expect(f.getAttribute('title')).toBe('T')
    expect(d.querySelector('figure')?.className).toContain('block-embed--16x9')
    expect(d.querySelector('.embed-frame')?.getAttribute('style')).toContain('16 / 9')
    expect(doc(renderHtml(<EmbedView aspect="1:1" embed={iframe} />)).querySelector('.embed-frame')?.getAttribute('style')).toContain('1 / 1')
  })

  it('iframe: unknown aspect falls back to 16:9, auto uses a fixed height', () => {
    expect(doc(renderHtml(<EmbedView aspect="weird" embed={iframe} />)).querySelector('.embed-frame')?.getAttribute('style')).toContain('16 / 9')
    expect(doc(renderHtml(<EmbedView aspect="auto" embed={iframe} />)).querySelector('.embed-frame')?.getAttribute('style')).toContain('height:352px')
    expect(
      doc(renderHtml(<EmbedView aspect="auto" embed={{ ...(iframe as object), height: 200 } as never} />)).querySelector('.embed-frame')?.getAttribute('style'),
    ).toContain('height:200px')
  })
})

describe('reusableBlock', () => {
  const inner = [{ blockType: 'pullQuote', id: 'q', quote: 'Inside' }]

  it('renders the pattern layout nested (no editor rows) inside .reusable-block', async () => {
    loadReusablePattern.mockResolvedValue({ layout: inner, status: 'ok', title: 'P' })
    const d = doc(await blockHtml('reusableBlock', { pattern: 4 }, { depth: 0 }))
    expect(d.querySelector('.reusable-block .layout--nested .pull-quote p')?.textContent).toBe('Inside')
    expect(loadReusablePattern).toHaveBeenCalledWith({ fake: true }, 4, { draft: false })
  })

  it('passes the draft flag through', async () => {
    setDraftMode(true)
    loadReusablePattern.mockResolvedValue({ status: 'missing' })
    const d = doc(await blockHtml('reusableBlock', { pattern: 4 }, { depth: 0 }))
    expect(loadReusablePattern).toHaveBeenCalledWith({ fake: true }, 4, { draft: true })
    expect(d.querySelector('.reusable-missing')).not.toBeNull()
  })

  it('renders nothing for a missing pattern outside draft mode', async () => {
    loadReusablePattern.mockResolvedValue({ status: 'missing' })
    const d = doc(await blockHtml('reusableBlock', { pattern: 4 }, { depth: 0 }))
    expect(d.querySelector('.reusable-block, .reusable-missing')).toBeNull()
  })

  it('does not load anything past the nesting limit or without renderers', async () => {
    const R = baseBlocks.reusableBlock as unknown as (p: unknown) => Promise<unknown>
    expect(await R({ block: { pattern: 1 }, blocks: baseBlocks, depth: 2 })).toBeNull()
    expect(await R({ block: { pattern: 1 }, depth: 0 })).toBeNull()
    expect(loadReusablePattern).not.toHaveBeenCalled()
  })

  it('treats an undefined depth as top level', async () => {
    loadReusablePattern.mockResolvedValue({ layout: [], status: 'ok', title: 'P' })
    const R = baseBlocks.reusableBlock as unknown as (p: unknown) => Promise<unknown>
    const el = (await R({ block: { pattern: 1 }, blocks: baseBlocks })) as React.ReactElement<{ depth: number }>
    expect(el.props.depth).toBe(0)
  })
})

describe('ReusableView', () => {
  it('shows a hint while drafting when the depth is too deep, and nothing when published', () => {
    const ok = { layout: [], status: 'ok', title: 'x' } as never
    expect(renderHtml(<ReusableView blocks={baseBlocks} depth={2} isDraft result={ok} />)).toContain('reusable-missing')
    expect(renderHtml(<ReusableView blocks={baseBlocks} depth={2} isDraft={false} result={ok} />)).toBe('')
  })
})

describe('baseBlocks', () => {
  it('has a renderer for every block type', () => {
    expect(Object.keys(baseBlocks).sort()).toEqual(
      ['adSlot', 'callToAction', 'callout', 'coverBanner', 'embed', 'featureCircles', 'formBlock', 'gallery', 'hero', 'html', 'image', 'intro', 'latestPosts', 'pullQuote', 'reusableBlock', 'text', 'twoColumns'],
    )
  })
})

import { describe, expect, it } from 'vitest'

import { inreadOptions, injectInread, inreadSlotTypes, parsePositions, type InreadBlock, type InreadOptions } from '@/ads/inread'

import { lexical, paragraph, text } from '../helpers/base'

const slotTypes = Array.from({ length: 5 }, (_, i) => ({ id: `s${i + 1}`, name: `inread${i + 1}`, role: 'inread' })) as never
const options = (over: Partial<InreadOptions> = {}): InreadOptions => ({
  countTypes: ['paragraph', 'list', 'quote', 'image'],
  positions: [1, 3, 9, 12, 15],
  slotTypes,
  ...over,
})

const p = (value: string) => paragraph(text(value))
const empty = () => paragraph()
const textBlock = (id: string, ...children: unknown[]): InreadBlock => ({ blockType: 'text', content: lexical(...children), id })
const paragraphs = (n: number, start = 1) => Array.from({ length: n }, (_, i) => p(`p${start + i}`))

type Child = { children?: Array<{ text: string }>; type?: string }

/** Flattens the result to a readable sequence: "p3" for paragraphs, "AD1" for in-read ads, block types otherwise. */
function sequence(blocks: InreadBlock[]): string[] {
  const out: string[] = []
  for (const block of blocks) {
    if (block.blockType === 'adSlot') out.push(`AD${String(block.slotIndex).replace('inread', '')}`)
    else if (block.blockType === 'text') {
      for (const child of (block.content as { root: { children: Child[] } }).root.children) {
        out.push(child.children?.[0]?.text ?? '<empty>')
      }
    } else out.push(block.blockType)
  }
  return out
}

describe('parsePositions', () => {
  it('parses, sorts and de-duplicates; drops invalid entries', () => {
    expect(parsePositions('1, 3, 9, 12, 15')).toEqual([1, 3, 9, 12, 15])
    expect(parsePositions('9,3,3, x, 0, -1, 2.5')).toEqual([3, 9])
    expect(parsePositions('')).toEqual([])
    expect(parsePositions(null)).toEqual([])
  })
})

describe('inreadSlotTypes / inreadOptions', () => {
  it('orders inread types naturally and ignores other roles', () => {
    const types = [
      { name: 'inread10', role: 'inread' },
      { name: 'inread2', role: 'inread' },
      { name: 'banner300x250', role: 'standard' },
      { name: 'inread1', role: 'inread' },
    ] as never
    expect(inreadSlotTypes(types).map((t) => t.name)).toEqual(['inread1', 'inread2', 'inread10'])
  })

  it('returns null when disabled or when there is nothing to place', () => {
    expect(inreadOptions({ inread: { enabled: false, positions: '1' } } as never, slotTypes)).toBeNull()
    expect(inreadOptions({ inread: { enabled: true, positions: '' } } as never, slotTypes)).toBeNull()
    expect(inreadOptions({ inread: { enabled: true, positions: '1' } } as never, [])).toBeNull()
  })

  it('reads positions and counted types from the settings', () => {
    const result = inreadOptions({ inread: { countBlockTypes: ['paragraph'], enabled: true, positions: '2, 4' } } as never, slotTypes)
    expect(result?.positions).toEqual([2, 4])
    expect(result?.countTypes).toEqual(['paragraph'])
  })
})

describe('injectInread', () => {
  it('inserts after units 1, 3, 9, 12 and 15 (not the last two) in a long text', () => {
    const { blocks, inserted } = injectInread({ layout: [textBlock('t', ...paragraphs(20))] }, options())
    expect(inserted).toBe(5)
    const seq = sequence(blocks as InreadBlock[])
    expect(seq.indexOf('AD1')).toBe(seq.indexOf('p1') + 1)
    expect(seq.indexOf('AD2')).toBe(seq.indexOf('p3') + 1)
    expect(seq.indexOf('AD3')).toBe(seq.indexOf('p9') + 1)
    expect(seq.indexOf('AD4')).toBe(seq.indexOf('p12') + 1)
    expect(seq.indexOf('AD5')).toBe(seq.indexOf('p15') + 1)
    expect(seq.filter((s) => s.startsWith('p'))).toHaveLength(20)
  })

  it('skips a position that falls in the last two units', () => {
    // 15 paragraphs: positions 1, 3, 9, 12 fit (<= 13); 15 is the last unit.
    expect(injectInread({ layout: [textBlock('t', ...paragraphs(15))] }, options()).inserted).toBe(4)
    // 3 paragraphs: only position 1 (<= total - 2 = 1); position 3 is the last unit.
    expect(injectInread({ layout: [textBlock('t', ...paragraphs(3))] }, options()).inserted).toBe(1)
    // 2 paragraphs: nothing at all.
    expect(injectInread({ layout: [textBlock('t', ...paragraphs(2))] }, options()).inserted).toBe(0)
  })

  it('never counts empty paragraphs', () => {
    const children = [p('a'), empty(), empty(), p('b'), empty(), p('c'), p('d'), p('e')]
    const { blocks } = injectInread({ layout: [textBlock('t', ...children)] }, options({ positions: [3] }))
    const seq = sequence(blocks as InreadBlock[])
    // unit 3 is "c" (the empties are skipped), the ad goes right after it
    expect(seq.indexOf('AD3')).toBe(-1)
    expect(seq.indexOf('AD1')).toBe(seq.indexOf('c') + 1)
  })

  it('splits a text block in the middle and keeps every node', () => {
    const { blocks } = injectInread({ layout: [textBlock('body', ...paragraphs(6))] }, options({ positions: [2] }))
    expect(blocks.map((b) => b.blockType)).toEqual(['text', 'adSlot', 'text'])
    expect((blocks[0] as InreadBlock).id).toBe('body~1')
    expect((blocks[2] as InreadBlock).id).toBe('body~2')
    const first = (blocks[0] as { content: { root: { children: unknown[]; type: string } } }).content.root
    expect(first.children).toHaveLength(2)
    expect(first.type).toBe('root')
    expect((blocks[2] as { content: { root: { children: unknown[] } } }).content.root.children).toHaveLength(4)
  })

  it('uses the k-th inread slot type and index inread<k>', () => {
    const { blocks } = injectInread({ layout: [textBlock('t', ...paragraphs(10))] }, options({ positions: [1, 3] }))
    const ads = (blocks as InreadBlock[]).filter((b) => b.blockType === 'adSlot')
    expect(ads.map((b) => b.slotIndex)).toEqual(['inread1', 'inread2'])
    expect(ads.map((b) => (b.slotType as { name: string }).name)).toEqual(['inread1', 'inread2'])
    expect(ads[0].id).toBe('inread-1')
  })

  it('does not split when the ad follows the last node of a text block', () => {
    const layout = [textBlock('a', ...paragraphs(2)), textBlock('b', ...paragraphs(8, 3))]
    const { blocks } = injectInread({ layout }, options({ positions: [2] }))
    expect(blocks.map((b) => b.blockType)).toEqual(['text', 'adSlot', 'text'])
    expect((blocks[0] as InreadBlock).id).toBe('a')
    expect((blocks[2] as InreadBlock).id).toBe('b')
  })

  it('caps the number of ads at the number of inread slot types', () => {
    const two = (slotTypes as unknown[]).slice(0, 2) as never
    const capped = injectInread({ layout: [textBlock('t', ...paragraphs(30))] }, options({ slotTypes: two }))
    expect(capped.inserted).toBe(2)
    expect((capped.blocks as InreadBlock[]).filter((b) => b.blockType === 'adSlot')).toHaveLength(2)
    // Six positions with five slot types: five ads.
    const six = injectInread({ layout: [textBlock('t', ...paragraphs(40))] }, options({ positions: [1, 2, 3, 4, 5, 6] }))
    expect(six.inserted).toBe(5)
  })

  it('counts lists, quotes and top-level image / pullQuote / gallery blocks by the configured types', () => {
    const list = { children: [{ children: [text('item')], type: 'listitem' }], type: 'list' }
    const quote = { children: [text('quote')], type: 'quote' }
    const layout: InreadBlock[] = [
      textBlock('t1', p('a'), list, quote),
      { blockType: 'image', id: 'img' },
      { blockType: 'pullQuote', id: 'pq' },
      { blockType: 'callout', id: 'co' },
      textBlock('t2', ...paragraphs(5)),
    ]
    // counted by default: a(1) list(2) quote(3) image(4); the pull quote is not counted
    const first = sequence(injectInread({ layout }, options({ positions: [4] })).blocks as InreadBlock[])
    expect(first.indexOf('AD1')).toBe(first.indexOf('image') + 1)
    // with pullQuote counted, unit 5 is the pull quote
    const second = sequence(
      injectInread({ layout }, options({ countTypes: ['paragraph', 'list', 'quote', 'image', 'pullQuote'], positions: [5] })).blocks as InreadBlock[],
    )
    expect(second.indexOf('AD1')).toBe(second.indexOf('pullQuote') + 1)
    // only paragraphs counted: the list and the quote are skipped, so unit 2 is the first paragraph (p1) of t2
    const third = sequence(injectInread({ layout }, options({ countTypes: ['paragraph'], positions: [2] })).blocks as InreadBlock[])
    expect(third.indexOf('AD1')).toBe(third.indexOf('p1') + 1)
  })

  it('wraps legacy content (no layout) as one text block', () => {
    const { blocks, inserted } = injectInread({ content: lexical(...paragraphs(8)), layout: [] }, options({ positions: [1] }))
    expect(inserted).toBe(1)
    expect(blocks.map((b) => b.blockType)).toEqual(['text', 'adSlot', 'text'])
    expect((blocks[0] as InreadBlock).id).toBe('legacy~1')
  })

  it('returns the body untouched when nothing is inserted', () => {
    const layout = [textBlock('t', ...paragraphs(2))]
    const result = injectInread({ layout }, options())
    expect(result.inserted).toBe(0)
    expect(result.blocks).toBe(layout)
    expect(injectInread({ content: null, layout: null }, options()).blocks).toEqual([])
  })
})

import type { AdSetting, AdSlotType } from '@/payload-types'

/** Lexical node, loosely typed (only what the counter needs). */
type LexicalNode = { children?: LexicalNode[]; text?: unknown; type?: string; [key: string]: unknown }
type LexicalRoot = { root: { children: LexicalNode[]; [key: string]: unknown }; [key: string]: unknown }

/** Any layout block; text blocks carry a Lexical `content`. */
export type InreadBlock = { blockType: string; content?: unknown; id?: string | null; [key: string]: unknown }

export type CountType = 'gallery' | 'image' | 'list' | 'paragraph' | 'pullQuote' | 'quote'

const LEXICAL_TYPES: Record<string, CountType | undefined> = { list: 'list', paragraph: 'paragraph', quote: 'quote', upload: 'image' }

/** `"1, 3, 9"` -> `[1, 3, 9]` (positive whole numbers, ascending, unique). Anything invalid is dropped. */
export function parsePositions(value: string | null | undefined): number[] {
  const numbers = String(value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => /^[1-9]\d*$/.test(part))
    .map(Number)
  return [...new Set(numbers)].sort((a, b) => a - b)
}

/** The in-read slot types in name order (`inread1`, `inread2`, ... `inread10`). */
export function inreadSlotTypes(slotTypes: AdSlotType[]): AdSlotType[] {
  return slotTypes
    .filter((type) => type.role === 'inread')
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
}

function hasText(node: LexicalNode): boolean {
  if (typeof node.text === 'string' && node.text.trim() !== '') return true
  return (node.children ?? []).some(hasText)
}

const asRoot = (content: unknown): LexicalRoot | null => {
  const root = content && typeof content === 'object' ? (content as { root?: unknown }).root : null
  return root && typeof root === 'object' && Array.isArray((root as { children?: unknown }).children)
    ? (content as LexicalRoot)
    : null
}

type Unit = { block: number; child: number }

function listUnits(blocks: InreadBlock[], counts: Set<string>): Unit[] {
  const units: Unit[] = []
  blocks.forEach((block, blockIndex) => {
    if (block.blockType === 'text') {
      const children = asRoot(block.content)?.root.children ?? []
      children.forEach((node, child) => {
        const type = LEXICAL_TYPES[node.type ?? '']
        if (!type || !counts.has(type)) return
        // Empty paragraphs (and empty lists/quotes) are spacing, never content.
        if (type !== 'image' && !hasText(node)) return
        units.push({ block: blockIndex, child })
      })
      return
    }
    if (block.blockType === 'image' || block.blockType === 'pullQuote' || block.blockType === 'gallery') {
      if (counts.has(block.blockType)) units.push({ block: blockIndex, child: -1 })
    }
  })
  return units
}

export type InreadOptions = {
  /** Which kinds of unit count towards a position. */
  countTypes: CountType[]
  /** After which counted unit an ad goes (ascending). */
  positions: number[]
  /** The `inread` slot types in order; the k-th ad uses the k-th one, so this caps the number of ads. */
  slotTypes: AdSlotType[]
}

export function inreadOptions(settings: AdSetting, slotTypes: AdSlotType[]): InreadOptions | null {
  if (settings.inread?.enabled === false) return null
  const types = inreadSlotTypes(slotTypes)
  const positions = parsePositions(settings.inread?.positions)
  if (!types.length || !positions.length) return null
  return {
    countTypes: (settings.inread?.countBlockTypes ?? ['paragraph', 'list', 'quote', 'image']) as CountType[],
    positions,
    slotTypes: types,
  }
}

/**
 * Injects `adSlot` blocks into a post body. Walks the top-level blocks; inside `text` blocks it
 * walks the Lexical root children, so one text block can be split into several. After the N-th
 * counted unit, when N is a position and the unit is not one of the last two, a synthetic
 * `adSlot` block (`inread<k>`) is inserted. A legacy body (`content` without `layout`) is treated as
 * one text block.
 */
export function injectInread<B extends InreadBlock>(
  input: { content?: unknown; layout?: B[] | null },
  options: InreadOptions,
): { blocks: (B | InreadBlock)[]; inserted: number } {
  const source: InreadBlock[] = input.layout?.length
    ? input.layout
    : asRoot(input.content)
      ? [{ blockType: 'text', content: input.content, id: 'legacy' }]
      : []
  const unchanged = { blocks: source as (B | InreadBlock)[], inserted: 0 }

  const units = listUnits(source, new Set(options.countTypes))
  const total = units.length
  const wanted = options.positions.filter((position) => position <= total - 2).slice(0, options.slotTypes.length)
  if (!wanted.length) return unchanged

  // "block:child" -> k (1-based ad number)
  const after = new Map<string, number>()
  wanted.forEach((position, index) => {
    const unit = units[position - 1]
    after.set(`${unit.block}:${unit.child}`, index + 1)
  })
  const adFor = (k: number): InreadBlock => ({
    blockType: 'adSlot',
    id: `inread-${k}`,
    slotIndex: `inread${k}`,
    slotType: options.slotTypes[k - 1],
  })

  const out: (B | InreadBlock)[] = []
  source.forEach((block, blockIndex) => {
    const root = block.blockType === 'text' ? asRoot(block.content) : null
    const children = root?.root.children ?? []
    const splitsHere = children.some((_, child) => after.has(`${blockIndex}:${child}`))

    if (!root || !splitsHere) {
      out.push(block)
      const k = after.get(`${blockIndex}:-1`)
      if (k) out.push(adFor(k))
      return
    }

    const pieces: (InreadBlock | { k: number })[] = []
    let chunk: LexicalNode[] = []
    const flush = () => {
      if (chunk.length) pieces.push({ ...block, content: { ...root, root: { ...root.root, children: chunk } } })
      chunk = []
    }
    children.forEach((node, child) => {
      chunk.push(node)
      const k = after.get(`${blockIndex}:${child}`)
      if (k) {
        flush()
        pieces.push({ k })
      }
    })
    flush()

    let part = 0
    const textPieces = pieces.filter((piece) => 'blockType' in piece).length
    for (const piece of pieces) {
      if ('k' in piece && !('blockType' in piece)) {
        out.push(adFor(piece.k))
      } else {
        part += 1
        const text = piece as InreadBlock
        out.push(textPieces > 1 ? { ...text, id: `${block.id ?? 'text'}~${part}` } : text)
      }
    }
  })

  return { blocks: out, inserted: wanted.length }
}

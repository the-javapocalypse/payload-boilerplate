import { RichText, type JSXConvertersFunction } from '@payloadcms/richtext-lexical/react'
import React from 'react'

import type { Post } from '@/payload-types'

type Content = NonNullable<Post['content']>

type LexicalNode = { children?: unknown; text?: unknown; type?: unknown }

function childrenOf(node: LexicalNode): LexicalNode[] {
  return Array.isArray(node.children) ? (node.children as LexicalNode[]) : []
}

/** A paragraph can take the drop cap when it opens with a word of text. */
function canDropCap(node: LexicalNode): boolean {
  const first = childrenOf(node)[0]
  return Boolean(
    first && first.type === 'text' && typeof first.text === 'string' && /^\S/.test(first.text),
  )
}

/** The first paragraph, in render order, that can carry the drop cap. Pure: no render-time state. */
function findDropCapParagraph(node: LexicalNode): LexicalNode | null {
  if (node.type === 'paragraph' && canDropCap(node)) return node
  for (const child of childrenOf(node)) {
    const found = findDropCapParagraph(child)
    if (found) return found
  }
  return null
}

export function ArticleBody({ data, dropCap = true }: { data: Content; dropCap?: boolean }) {
  const target = dropCap ? findDropCapParagraph(data.root as unknown as LexicalNode) : null

  const converters: JSXConvertersFunction = ({ defaultConverters }) => ({
    ...defaultConverters,
    paragraph: (args) => {
      const renderParagraph = defaultConverters.paragraph
      if (typeof renderParagraph !== 'function') return null
      if (!target || args.node !== (target as unknown)) return renderParagraph(args)

      const children = Array.isArray(args.node.children) ? args.node.children : []
      const first = children[0]
      const text = first && 'text' in first && typeof first.text === 'string' ? first.text : ''
      const match = text.match(/^(\S+)([\s\S]*)$/)

      if (!first || !match?.[1]) return renderParagraph(args)

      const tail = match[2]
      const following = tail ? [{ ...first, text: tail }, ...children.slice(1)] : children.slice(1)

      return (
        <p>
          <span className="drop">{match[1]}</span>
          {args.nodesToJSX({ nodes: following, parent: args.node })}
        </p>
      )
    },
  })

  return <RichText className="article-body" converters={converters} data={data} />
}

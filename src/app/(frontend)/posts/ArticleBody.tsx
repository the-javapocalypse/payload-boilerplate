import { RichText, type JSXConvertersFunction } from '@payloadcms/richtext-lexical/react'
import React from 'react'

import type { Post } from '@/payload-types'

type Content = NonNullable<Post['content']>

export function ArticleBody({ data, dropCap = true }: { data: Content; dropCap?: boolean }) {
  let dropped = !dropCap

  const converters: JSXConvertersFunction = ({ defaultConverters }) => ({
    ...defaultConverters,
    paragraph: (args) => {
      const renderParagraph = defaultConverters.paragraph
      if (typeof renderParagraph !== 'function') return null
      if (dropped) return renderParagraph(args)

      const children = Array.isArray(args.node.children) ? args.node.children : []
      const first = children[0]
      const text =
        first && first.type === 'text' && 'text' in first && typeof first.text === 'string'
          ? first.text
          : null
      const match = text?.match(/^(\S+)([\s\S]*)$/)

      if (!first || !match?.[1]) return renderParagraph(args)

      dropped = true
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

import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import { RenderLayout } from '@/frontend/RenderLayout'

import type { PageTemplateProps } from '../../contract'
import { DefaultPage } from '../../base/templates/Page'

/** Page template `wide`: left-aligned display title, full-bleed hero, 760px body. */
export function WidePage(props: PageTemplateProps) {
  const { blocks, hero, isDraft, page } = props
  if (!page) return <DefaultPage {...props} />

  const layout = page.layout ?? []

  return (
    <article
      className="article page ooo-article ooo-article--page"
      data-template="wide"
      {...payloadEditable.scope({ collection: 'pages', id: page.id })}
    >
      <div className="ooo-article-head">
        <h1 {...payloadEditable('title')}>{page.title}</h1>
      </div>
      {hero ? (
        <figure className="ooo-figure">
          <img
            alt={hero.alt}
            data-img
            height={hero.height}
            src={hero.url}
            width={hero.width}
            {...payloadEditable('hero')}
          />
        </figure>
      ) : null}
      <div className="ooo-article-body">
        {layout.length ? (
          <RenderLayout blocks={blocks} layout={layout} />
        ) : isDraft ? (
          <div {...payloadEditable.container('layout')}>
            <p className="dek">Body</p>
          </div>
        ) : null}
      </div>
    </article>
  )
}

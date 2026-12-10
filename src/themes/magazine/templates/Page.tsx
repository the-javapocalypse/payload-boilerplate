import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import { RenderLayout } from '@/frontend/RenderLayout'

import type { PageTemplateProps } from '../../contract'
import { DefaultPage, PageTitle } from '../../base/templates/Page'

/** Page template `wide`: centred headline, full-bleed hero, 760px body. */
export function WidePage(props: PageTemplateProps) {
  const { blocks, frontPage, hero, isDraft, page } = props
  if (!page) return <DefaultPage {...props} />

  const layout = page.layout ?? []

  return (
    <article
      className="article page mag-article mag-article--page"
      data-template="wide"
      {...payloadEditable.scope({ collection: 'pages', id: page.id })}
    >
      <div className="mag-article-head">
        <PageTitle frontPage={frontPage} title={page.title} />
      </div>
      {hero ? (
        <figure className="mag-hero">
          <img
            alt={hero.alt}
            height={hero.height}
            src={hero.url}
            width={hero.width}
            {...payloadEditable('hero')}
          />
        </figure>
      ) : null}
      <div className="mag-article-body">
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

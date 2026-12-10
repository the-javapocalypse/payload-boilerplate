import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import { RenderLayout } from '@/frontend/RenderLayout'

import type { PageTemplateProps } from '../../contract'

function PageArticle({ template, ...props }: PageTemplateProps & { template: string }) {
  const { blocks, hero, isDraft, page } = props

  if (!page) {
    return (
      <article className="article page" data-template="default">
        <h1>Draft preview</h1>
        <p className="dek">Start typing a title to see your page here.</p>
      </article>
    )
  }

  const layout = page.layout ?? []

  return (
    <article
      className="article page"
      data-template={template}
      {...payloadEditable.scope({ collection: 'pages', id: page.id })}
    >
      <h1 {...payloadEditable('title')}>{page.title}</h1>
      {hero ? (
        <img
          alt={hero.alt}
          className="hero"
          data-img
          height={hero.height}
          src={hero.url}
          width={hero.width}
          {...payloadEditable('hero')}
        />
      ) : null}
      {layout.length ? (
        <RenderLayout blocks={blocks} layout={layout} />
      ) : isDraft ? (
        <div {...payloadEditable.container('layout')}>
          <p className="dek">Body</p>
        </div>
      ) : null}
    </article>
  )
}

/** Builds a page template component whose root carries `data-template="<key>"`. */
export function makePageTemplate(key: string) {
  function PageTemplate(props: PageTemplateProps) {
    return <PageArticle {...props} template={key} />
  }
  PageTemplate.displayName = `PageTemplate(${key})`
  return PageTemplate
}

export const DefaultPage = makePageTemplate('default')
export const FullWidthPage = makePageTemplate('full-width')
export const LandingPage = makePageTemplate('landing')

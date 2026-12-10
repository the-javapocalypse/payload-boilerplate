import { payloadEditable } from '@payload-inline-visual-editor/react'
import React from 'react'

import { RenderLayout } from '@/frontend/RenderLayout'

import type { PageTemplateProps } from '../../contract'

/**
 * The page `h1`. On the static front page it is the visually hidden `h1.index-title` holding the
 * site title (like the posts index); everywhere else the editable page title.
 */
export function PageTitle({
  className,
  frontPage,
  title,
}: {
  className?: string
  frontPage?: PageTemplateProps['frontPage']
  title: string
}) {
  if (frontPage) return <h1 className="index-title">{frontPage.siteTitle}</h1>
  return (
    <h1 className={className} {...payloadEditable('title')}>
      {title}
    </h1>
  )
}

function PageArticle({ template, ...props }: PageTemplateProps & { template: string }) {
  const { blocks, frontPage, hero, isDraft, page } = props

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
      <PageTitle frontPage={frontPage} title={page.title} />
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

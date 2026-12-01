import { payloadEditable, VisualEditing } from '@payload-inline-visual-editor/react'
import React from 'react'

import type { Media, Page } from '@/payload-types'

import { RenderLayout } from './posts/blocks/RenderLayout'
import { RefreshRouteOnSave } from './posts/RefreshRouteOnSave'

function serverURL(): string {
  return process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'
}

function mediaImage(media: number | Media | null | undefined): { alt: string; url: string } | null {
  if (!media || typeof media === 'number' || !media.url) return null
  return { alt: media.alt, url: media.url }
}

/** Renders one Page document. Shared by the homepage (static page) and the catch-all route. */
export function PageView({ isDraft, page }: { isDraft: boolean; page: Page }) {
  const hero = mediaImage(page.hero)
  const layout = page.layout ?? []
  const template = page.template ?? 'default'

  return (
    <article
      className="article page"
      data-template={template}
      {...payloadEditable.scope({ collection: 'pages', id: page.id })}
    >
      {isDraft ? <RefreshRouteOnSave /> : null}
      <VisualEditing draft={isDraft} serverURL={serverURL()} />
      <h1 {...payloadEditable('title')}>{page.title}</h1>
      {hero ? (
        <img alt={hero.alt} className="hero" src={hero.url} {...payloadEditable('hero')} />
      ) : null}
      {layout.length ? (
        <RenderLayout layout={layout} />
      ) : isDraft ? (
        <div {...payloadEditable.container('layout')}>
          <p className="dek">Body</p>
        </div>
      ) : null}
    </article>
  )
}

/** Draft-mode placeholder for a page that has no saved title/slug yet. */
export function EmptyPageDraft() {
  return (
    <article className="article page" data-template="default">
      <RefreshRouteOnSave />
      <VisualEditing draft serverURL={serverURL()} />
      <h1>Draft preview</h1>
      <p className="dek">Start typing a title to see your page here.</p>
    </article>
  )
}

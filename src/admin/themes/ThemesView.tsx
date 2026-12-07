import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import type { AdminViewServerProps } from 'payload'
import React from 'react'

import { requireAdminUser } from '../requireUser'
import { isAdminUser } from '../../access'
import { DEFAULT_ACTIVE_THEME } from '../../globals/Themes'
import { manifests as themes } from '../../themes/registry.manifests.generated'
import { ThemeActions } from './ThemeActions'

export async function ThemesView(props: AdminViewServerProps) {
  const { initPageResult, params, searchParams } = props
  requireAdminUser(props, '/admin/themes')
  const { req, permissions, visibleEntities } = initPageResult
  const isAdmin = isAdminUser(req.user)

  let activeSlug: string = DEFAULT_ACTIVE_THEME
  if (isAdmin) {
    const global = await req.payload.findGlobal({ slug: 'themes', depth: 0 })
    if (global.activeTheme) activeSlug = global.activeTheme
  }

  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={initPageResult.locale}
      params={params}
      payload={req.payload}
      permissions={permissions}
      searchParams={searchParams}
      user={req.user ?? undefined}
      viewType="list"
      visibleEntities={visibleEntities}
    >
      <Gutter>
        <h1 className="themes-heading">Themes</h1>
        {!isAdmin ? (
          <p>Only administrators can manage themes.</p>
        ) : (
          <>
            <p className="themes-intro">
              Choose how the public site looks. Colours, fonts, navbar and footer stay in Appearance.
            </p>
            <div className="themes-grid">
              {Object.values(themes).map((theme) => {
                const active = theme.slug === activeSlug
                const parent = theme.parent ? themes[theme.parent] : undefined
                return (
                  <article
                    className={`themes-card${active ? ' themes-card--active' : ''}`}
                    data-active={active ? 'true' : 'false'}
                    data-theme-slug={theme.slug}
                    key={theme.slug}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img alt={`${theme.name} screenshot`} className="themes-card__shot" src={theme.screenshot} />
                    <div className="themes-card__body">
                      <h2 className="themes-card__name">
                        {theme.name}
                        {active && <span className="themes-card__badge">Active</span>}
                      </h2>
                      <p className="themes-card__meta">
                        Version {theme.version}
                        {theme.parent ? ` · Child of ${parent?.name ?? theme.parent}` : ''}
                      </p>
                      <p className="themes-card__desc">{theme.description}</p>
                      <ThemeActions
                        active={active}
                        hasAppearanceDefaults={Boolean(theme.appearanceDefaults)}
                        name={theme.name}
                        slug={theme.slug}
                      />
                    </div>
                  </article>
                )
              })}
            </div>
          </>
        )}
      </Gutter>
    </DefaultTemplate>
  )
}

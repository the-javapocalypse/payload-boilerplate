'use client'

import { usePathname } from 'next/navigation'
import React, { useEffect, useState } from 'react'

import { adminEditUrl, editTargetFor } from './adminBarTarget'

const CSS = `
body.has-admin-bar{padding-top:32px}
#ooo-admin-bar{position:fixed;top:0;left:0;right:0;z-index:99999;height:32px;display:flex;align-items:center;gap:4px;padding:0 12px;background:#1d2327;color:#f0f0f1;font:13px/1 system-ui,-apple-system,"Segoe UI",sans-serif;box-sizing:border-box}
#ooo-admin-bar a,#ooo-admin-bar button{color:inherit;text-decoration:none;background:none;border:0;font:inherit;cursor:pointer;padding:0 10px;height:32px;display:inline-flex;align-items:center}
#ooo-admin-bar a:hover,#ooo-admin-bar button:hover,#ooo-admin-bar .ooo-ab-new:hover>span{background:#2c3338;color:#72aee6}
#ooo-admin-bar .ooo-ab-spacer{flex:1}
#ooo-admin-bar .ooo-ab-new{position:relative}
#ooo-admin-bar .ooo-ab-new>span{height:32px;display:inline-flex;align-items:center;padding:0 10px;cursor:default}
#ooo-admin-bar .ooo-ab-menu{display:none;position:absolute;top:32px;left:0;background:#2c3338;min-width:120px}
#ooo-admin-bar .ooo-ab-new:hover .ooo-ab-menu,#ooo-admin-bar .ooo-ab-new:focus-within .ooo-ab-menu{display:block}
#ooo-admin-bar .ooo-ab-menu a{display:flex}
@media (max-width:600px){#ooo-admin-bar .ooo-ab-hide{display:none}}
`

export function AdminBarClient({ adminPath, siteTitle, userName }: { adminPath: string; siteTitle: string; userName: string }) {
  const pathname = usePathname()
  const [edit, setEdit] = useState<{ href: string; label: string; path: string } | null>(null)

  useEffect(() => {
    const target = editTargetFor(pathname)
    if (!target) return
    const controller = new AbortController()
    const query = new URLSearchParams({
      depth: '0',
      draft: 'true',
      limit: '1',
      'select[id]': 'true',
      'where[slug][equals]': target.slug,
    })
    fetch(`/api/${target.collection}?${query.toString()}`, { credentials: 'same-origin', signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { docs?: { id: number | string }[] } | null) => {
        const id = json?.docs?.[0]?.id
        if (id != null) {
          setEdit({
            href: adminEditUrl(adminPath, target.collection, id),
            label: target.collection === 'posts' ? 'Edit Post' : 'Edit Page',
            path: pathname,
          })
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [adminPath, pathname])

  async function logout() {
    try {
      await fetch('/api/users/logout', { credentials: 'same-origin', method: 'POST' })
    } finally {
      window.location.reload()
    }
  }

  return (
    <div aria-label="Admin bar" id="ooo-admin-bar" role="navigation">
      <style>{CSS}</style>
      <a href={adminPath}>{siteTitle}</a>
      <div className="ooo-ab-new">
        <span>+ New</span>
        <div className="ooo-ab-menu">
          <a href={`${adminPath}/collections/posts/create`}>Post</a>
          <a href={`${adminPath}/collections/pages/create`}>Page</a>
        </div>
      </div>
      {edit && edit.path === pathname ? <a href={edit.href}>{edit.label}</a> : null}
      <a className="ooo-ab-hide" href={`${adminPath}/globals/appearance-settings`}>
        Customize
      </a>
      <span className="ooo-ab-spacer" />
      <span className="ooo-ab-hide" style={{ padding: '0 10px' }}>
        Howdy, {userName}
      </span>
      <button onClick={logout} type="button">
        Log out
      </button>
    </div>
  )
}

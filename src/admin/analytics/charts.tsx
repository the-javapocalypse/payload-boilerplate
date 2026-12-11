/**
 * Small, dependency-free chart primitives for the analytics admin: CSS bars and SVG sparklines. Every
 * chart has a text equivalent (values are always printed; SVGs carry an aria-label).
 */
import React from 'react'

import type { ContentRef } from '@/analytics/types'

/** Horizontal bar whose length is `fraction` (0..1) of the track. Decorative: the value is printed beside it. */
export function Bar({ fraction, tone = 'accent' }: { fraction: number; tone?: 'accent' | 'muted' | 'positive' }) {
  const width = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0)) * 100
  return (
    <span aria-hidden="true" className={`ooo-an-bar ooo-an-bar--${tone}`}>
      <span className="ooo-an-bar__fill" style={{ width: `${width.toFixed(1)}%` }} />
    </span>
  )
}

export interface BarRow {
  key: string
  label: React.ReactNode
  value: string
  fraction: number
  meta?: React.ReactNode
}

/** Ranked list of labelled bars. */
export function BarList({ caption, rows }: { caption: string; rows: BarRow[] }) {
  return (
    <ol aria-label={caption} className="ooo-an-bars">
      {rows.map((row) => (
        <li className="ooo-an-bars__row" key={row.key}>
          <div className="ooo-an-bars__head">
            <span className="ooo-an-bars__label">{row.label}</span>
            <span className="ooo-an-bars__value">{row.value}</span>
          </div>
          <Bar fraction={row.fraction} />
          {row.meta ? <div className="ooo-an-bars__meta">{row.meta}</div> : null}
        </li>
      ))}
    </ol>
  )
}

/** Line sparkline. `label` describes the series for screen readers. */
export function Sparkline({ label, values, height = 32, width = 120 }: { label: string; values: number[]; height?: number; width?: number }) {
  if (values.length < 2) return null
  const max = Math.max(...values, 1)
  const step = width / (values.length - 1)
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(height - 2 - (v / max) * (height - 4)).toFixed(1)}`)
  const area = `0,${height} ${points.join(' ')} ${width},${height}`
  return (
    <svg aria-label={label} className="ooo-an-spark" preserveAspectRatio="none" role="img" viewBox={`0 0 ${width} ${height}`}>
      <polygon className="ooo-an-spark__area" points={area} />
      <polyline className="ooo-an-spark__line" fill="none" points={points.join(' ')} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Stacked 100% bar for shares (e.g. traffic sources). */
export function StackedBar({ caption, parts }: { caption: string; parts: { key: string; label: string; share: number }[] }) {
  return (
    <div aria-label={caption} className="ooo-an-stack" role="img">
      {parts
        .filter((p) => p.share > 0)
        .map((p, i) => (
          <span
            className={`ooo-an-stack__part ooo-an-stack__part--${i % 6}`}
            key={p.key}
            style={{ width: `${(p.share * 100).toFixed(2)}%` }}
            title={`${p.label}: ${(p.share * 100).toFixed(0)}%`}
          />
        ))}
    </div>
  )
}

/** Title linking to the public page, plus a small "Edit" link to the admin. */
export function ContentLink({ content }: { content: ContentRef }) {
  return (
    <span className="ooo-an-content">
      {content.publicUrl ? (
        <a className="ooo-an-content__title" href={content.publicUrl} rel="noopener" target="_blank">
          {content.title}
        </a>
      ) : (
        <span className="ooo-an-content__title">{content.title}</span>
      )}
      {content.adminUrl ? (
        <a aria-label={`Edit “${content.title}”`} className="ooo-an-content__edit" href={content.adminUrl}>
          Edit
        </a>
      ) : null}
    </span>
  )
}

export function Delta({ value }: { value: number | null }) {
  if (value === null) return <span className="ooo-an-delta ooo-an-delta--new">New</span>
  const pct = Math.round(value * 100)
  const tone = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'
  const text = pct === 0 ? '0%' : `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`
  return (
    <span className={`ooo-an-delta ooo-an-delta--${tone}`}>
      <span aria-hidden="true">{tone === 'up' ? '▲ ' : tone === 'down' ? '▼ ' : ''}</span>
      {text}
    </span>
  )
}

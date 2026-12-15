/**
 * Architecture guard (docs/analytics.md): PostHog is one adapter behind our own analytics service.
 * Nothing outside src/analytics/providers/posthog/ may use PostHog's SDK, raw event properties, Query
 * API paths or HogQL; the admin and the frontend import the provider-agnostic modules only.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '../..')
const SRC = path.join(ROOT, 'src')
const POSTHOG_DIR = path.join(SRC, 'analytics/providers/posthog')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return walk(full)
    return /\.(ts|tsx|js|mjs)$/.test(name) && !name.endsWith('.generated.ts') ? [full] : []
  })
}

/** Code without comments (so docs may mention PostHog by name). */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
}

const code = (file: string) => stripComments(readFileSync(file, 'utf8'))

function imports(source: string): string[] {
  return [...source.matchAll(/(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1] ?? m[2])
}

const rel = (file: string) => path.relative(ROOT, file)
const FILES = walk(SRC)
const outsidePosthog = FILES.filter((f) => !f.startsWith(POSTHOG_DIR + path.sep))

const VENDOR_PATTERNS: [string, RegExp][] = [
  ['PostHog SDK', /posthog-(js|node)/i],
  ['HogQL', /hogql/i],
  ['PostHog Query API path', /\/api\/projects\//],
  ['PostHog cloud host', /\.posthog\.com/i],
  ['PostHog event properties', /\$(session_id|geoip_\w+|process_person_profile|current_url|pathname|referring_domain|lib)\b|['"]\$ip['"]/],
]

describe('analytics architecture', () => {
  it('scans a meaningful set of files', () => {
    expect(FILES.length).toBeGreaterThan(100)
    expect(FILES.some((f) => f.startsWith(POSTHOG_DIR))).toBe(true)
  })

  it.each(VENDOR_PATTERNS)('no %s outside the PostHog adapter', (_label, pattern) => {
    const offenders = outsidePosthog.filter((file) => pattern.test(code(file))).map(rel)
    expect(offenders).toEqual([])
  })

  it('only the provider registry imports concrete providers', () => {
    const offenders = outsidePosthog
      .filter((file) => !file.startsWith(path.join(SRC, 'analytics/providers') + path.sep))
      .filter((file) => rel(file) !== 'src/analytics/registry.ts')
      .filter((file) => imports(code(file)).some((spec) => /(^|\/)providers(\/|$)/.test(spec) && /analytics|^\.\.?\//.test(spec) && !spec.includes('payload')))
      .map(rel)
    expect(offenders).toEqual([])
  })

  it('the admin, app routes and frontend use the public analytics modules only', () => {
    const allowed = new Set(['types', 'range', 'service', 'server', 'config', 'article', 'collect', 'content', 'events', 'client/AnalyticsRoot', 'client/TrackArticle', 'client/ads'])
    const consumers = FILES.filter((f) => /src\/(admin|app|frontend|themes)\//.test(f))
    const offenders: string[] = []
    for (const file of consumers) {
      for (const spec of imports(code(file))) {
        const match = spec.match(/^@\/analytics\/(.+)$/)
        if (match && !allowed.has(match[1])) offenders.push(`${rel(file)} → ${spec}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('themes never need analytics code', () => {
    const offenders = FILES.filter((f) => f.includes(`${path.sep}themes${path.sep}`)).filter((f) => imports(code(f)).some((s) => s.includes('analytics')))
    expect(offenders.map(rel)).toEqual([])
  })

  it('client code never imports server-side analytics modules', () => {
    const clientFiles = FILES.filter((f) => /^['"]use client['"]/m.test(readFileSync(f, 'utf8')) || f.includes(path.join('analytics', 'client')))
    const offenders: string[] = []
    for (const file of clientFiles) {
      for (const spec of imports(code(file))) {
        if (/(analytics\/|^\.\.?\/)(server|service|registry|collect|content|providers)(\/|$)/.test(spec)) offenders.push(`${rel(file)} → ${spec}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('the guard itself catches violations', () => {
    expect(VENDOR_PATTERNS.some(([, p]) => p.test("const q = { kind: 'HogQLQuery' }"))).toBe(true)
    expect(VENDOR_PATTERNS.some(([, p]) => p.test("props.$session_id"))).toBe(true)
    expect(imports("import { x } from '@/analytics/providers/posthog'\nconst m = import('./tracker')")).toEqual(['@/analytics/providers/posthog', './tracker'])
    expect(stripComments('a // HogQL here\n/* hogql */ b')).not.toMatch(/hogql/i)
    // The adapter itself is exactly what the patterns are meant to catch.
    const adapter = code(path.join(POSTHOG_DIR, 'hogql.ts'))
    expect(VENDOR_PATTERNS.filter(([, p]) => p.test(adapter)).length).toBeGreaterThan(0)
  })
})

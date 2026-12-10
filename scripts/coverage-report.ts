/**
 * Dev tool: prints uncovered lines/functions per directory from coverage/coverage-summary.json,
 * worst first. Not a gate.
 *
 * Usage: tsx scripts/coverage-report.ts [--depth 2] [--files]
 *   --depth N  group by the first N path segments under src/ (default 1; e.g. 2 = src/themes/base)
 *   --files    also list the 25 files with the most uncovered lines
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

type Metric = { total: number; covered: number }
type Entry = { lines: Metric; functions: Metric; statements: Metric; branches: Metric }

const depthArg = process.argv.indexOf('--depth')
const depth = depthArg > -1 ? Number(process.argv[depthArg + 1]) : 1
const showFiles = process.argv.includes('--files')
const summaryPath = path.resolve('coverage/coverage-summary.json')
if (!existsSync(summaryPath)) {
  console.error('No coverage/coverage-summary.json; run `npm run test:coverage` first.')
  process.exit(2)
}

const summary = JSON.parse(readFileSync(summaryPath, 'utf8')) as Record<string, Entry>
const srcRoot = path.resolve('src') + path.sep
const groups = new Map<string, { files: number; touched: number; lines: Metric; functions: Metric }>()
const perFile: { file: string; missed: number }[] = []

for (const [file, e] of Object.entries(summary)) {
  if (file === 'total') continue
  const rel = file.startsWith(srcRoot) ? file.slice(srcRoot.length) : file
  const parts = rel.split(path.sep)
  const dirs = parts.slice(0, Math.min(depth, parts.length - 1)).join('/')
  const key = dirs ? `src/${dirs}` : 'src (top-level files)'
  const g = groups.get(key) ?? { files: 0, touched: 0, lines: { total: 0, covered: 0 }, functions: { total: 0, covered: 0 } }
  if (e.lines.total > 0) {
    g.files++
    if (e.lines.covered > 0) g.touched++
  }
  g.lines.total += e.lines.total
  g.lines.covered += e.lines.covered
  g.functions.total += e.functions.total
  g.functions.covered += e.functions.covered
  groups.set(key, g)
  perFile.push({ file: rel, missed: e.lines.total - e.lines.covered })
}

const pct = (m: Metric) => (m.total ? ((m.covered / m.total) * 100).toFixed(1) + '%' : '-')
const rows = [...groups.entries()]
  .map(([dir, g]) => ({ dir, ...g, missed: g.lines.total - g.lines.covered }))
  .sort((a, b) => b.missed - a.missed)

const pad = (s: string | number, n: number) => String(s).padStart(n)
console.log(`${'directory'.padEnd(34)}${pad('files', 6)}${pad('touched', 9)}${pad('lines', 8)}${pad('missed', 8)}${pad('line%', 8)}${pad('func%', 8)}`)
for (const r of rows) {
  console.log(`${r.dir.padEnd(34)}${pad(r.files, 6)}${pad(r.touched, 9)}${pad(r.lines.total, 8)}${pad(r.missed, 8)}${pad(pct(r.lines), 8)}${pad(pct(r.functions), 8)}`)
}
const t = summary.total
console.log(`\nTOTAL lines ${pct(t.lines)} functions ${pct(t.functions)} statements ${pct(t.statements)} branches ${pct(t.branches)}`)

if (showFiles) {
  console.log('\nMost uncovered lines:')
  for (const f of perFile.sort((a, b) => b.missed - a.missed).slice(0, 25)) console.log(`${pad(f.missed, 6)}  ${f.file}`)
}

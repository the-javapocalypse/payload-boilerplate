/**
 * File-coverage gate. Reads coverage/coverage-summary.json (vitest `json-summary` reporter) and
 * fails if fewer than MIN_PERCENT (default 95) of the included source files have at least one
 * covered line. Files with no executable lines (type-only) are ignored.
 *
 * Usage: tsx scripts/coverage-files.ts [--min 95] [--summary coverage/coverage-summary.json]
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

type Entry = { lines: { total: number; covered: number } }

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const min = Number(arg('min', process.env.MIN_FILE_COVERAGE || '95'))
const summaryPath = path.resolve(arg('summary', 'coverage/coverage-summary.json'))

if (!existsSync(summaryPath)) {
  console.error(`No ${summaryPath}; run vitest with --coverage first.`)
  process.exit(2)
}

const summary = JSON.parse(readFileSync(summaryPath, 'utf8')) as Record<string, Entry>
const files = Object.entries(summary).filter(([key, v]) => key !== 'total' && v.lines.total > 0)
const untouched = files.filter(([, v]) => v.lines.covered === 0).map(([file]) => path.relative(process.cwd(), file))
const touched = files.length - untouched.length
const percent = files.length ? (touched / files.length) * 100 : 100

console.log(`File coverage: ${percent.toFixed(2)}% (${touched}/${files.length} files have a covered line, need ${min}%)`)
if (untouched.length) {
  console.log(`Untouched files (${untouched.length}):`)
  for (const file of untouched.sort()) console.log(`  ${file}`)
}
if (percent < min) {
  console.error('File coverage gate FAILED.')
  process.exit(1)
}

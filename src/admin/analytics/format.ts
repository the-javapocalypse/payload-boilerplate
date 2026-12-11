/** Display helpers for the analytics admin (pure). */

export function formatCount(n: number): string {
  if (!Number.isFinite(n)) return '0'
  const abs = Math.abs(n)
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`
  if (abs >= 10_000) return `${(n / 1000).toFixed(abs >= 100_000 ? 0 : 1).replace(/\.0$/, '')}k`
  return Math.round(n).toLocaleString('en')
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '–'
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  const rest = s % 60
  if (m < 60) return rest ? `${m}m ${rest}s` : `${m}m`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

export function formatPercent(fraction: number | null | undefined, digits = 0): string {
  if (fraction === null || fraction === undefined || !Number.isFinite(fraction)) return '–'
  return `${(fraction * 100).toFixed(digits)}%`
}

/** Relative change, e.g. +12% / −4%; null when there is no baseline. */
export function change(current: number, previous: number): number | null {
  if (!previous) return null
  return (current - previous) / previous
}

export function formatChange(value: number | null): string {
  if (value === null) return 'new'
  const pct = Math.round(value * 100)
  if (pct === 0) return '0%'
  return `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`
}

export function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC'
}

const SOURCE_LABELS: Record<string, string> = {
  campaign: 'Campaigns',
  direct: 'Direct',
  email: 'Email',
  referral: 'Referrals',
  search: 'Search',
  social: 'Social',
}

export const sourceLabel = (source: string) => SOURCE_LABELS[source] ?? source

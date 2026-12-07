import { siteConfig } from '../site.config'

export type DateFormat = 'long' | 'medium' | 'short' | 'iso'

export type DateSettings = {
  dateFormat?: string | null
  language?: string | null
  timezone?: string | null
}

const FORMATS: Record<Exclude<DateFormat, 'iso'>, Intl.DateTimeFormatOptions> = {
  long: { day: 'numeric', month: 'long', year: 'numeric' }, // 1 December 2026
  medium: { day: 'numeric', month: 'short', year: 'numeric' }, // 1 Dec 2026
  short: { day: '2-digit', month: '2-digit', year: 'numeric' }, // 01/12/2026
}

function validTimeZone(timeZone: string | null | undefined): string {
  const candidate = (timeZone ?? '').trim() || 'UTC'
  try {
    new Intl.DateTimeFormat('en', { timeZone: candidate })
    return candidate
  } catch {
    return 'UTC'
  }
}

function validLocale(locale: string | null | undefined): string {
  const candidate = (locale ?? '').trim() || siteConfig.locale
  try {
    return Intl.getCanonicalLocales(candidate)[0] ?? siteConfig.locale
  } catch {
    return siteConfig.locale
  }
}

/** Formats a date with the Site settings format, timezone and language. Null for empty/invalid input. */
export function formatDate(
  value: string | Date | null | undefined,
  settings: DateSettings = {},
): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null

  const timeZone = validTimeZone(settings.timezone)
  if (settings.dateFormat === 'iso') {
    // en-CA formats as yyyy-mm-dd.
    return new Intl.DateTimeFormat('en-CA', {
      day: '2-digit',
      month: '2-digit',
      timeZone,
      year: 'numeric',
    }).format(date)
  }

  const options = FORMATS[(settings.dateFormat as keyof typeof FORMATS) ?? 'long'] ?? FORMATS.long
  return new Intl.DateTimeFormat(validLocale(settings.language), { ...options, timeZone }).format(
    date,
  )
}

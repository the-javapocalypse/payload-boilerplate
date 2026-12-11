let names: Intl.DisplayNames | null = null

/** English country name for an ISO 3166-1 alpha-2 code; the code itself when unknown. */
export function countryName(code: string): string {
  const upper = code.toUpperCase()
  if (!/^[A-Z]{2}$/.test(upper) || upper === 'ZZ') return 'Unknown'
  try {
    names ??= new Intl.DisplayNames(['en'], { type: 'region' })
    return names.of(upper) ?? upper
  } catch {
    return upper
  }
}

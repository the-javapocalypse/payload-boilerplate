export function backgroundLuminance(color: string | null | undefined): number | null {
  if (!color) return null
  const hex = color.trim().match(/^#([0-9a-f]{6})$/i)
  if (!hex) {
    const hsl = color.match(/hsl\(\s*[\d.]+\s+[\d.]+%\s+([\d.]+)%/i)
    return hsl ? Number(hsl[1]) / 100 : null
  }
  const value = Number.parseInt(hex[1], 16)
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => {
    const scaled = channel / 255
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

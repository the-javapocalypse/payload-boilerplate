import type { Block } from 'payload'

/**
 * Payload's drawer reads `admin.group` and `admin.images`.
 * The presets plugin drawer reads `admin.custom.group` and the deprecated `imageURL`.
 */
export function withBlockPresentation(block: Block, group: string): Block {
  const label = typeof block.labels?.singular === 'string' ? block.labels.singular : block.slug
  const thumbnail = `/blocks/${block.slug}.svg`
  const icon = `/blocks/${block.slug}-icon.svg`

  return {
    ...block,
    imageAltText: label,
    imageURL: thumbnail,
    admin: {
      ...block.admin,
      custom: {
        ...block.admin?.custom,
        group,
      },
      group,
      images: {
        icon: { alt: label, url: icon },
        thumbnail: { alt: label, url: thumbnail },
      },
    },
  }
}

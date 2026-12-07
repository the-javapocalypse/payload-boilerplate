import type { Block } from 'payload'

import { withBlockPresentation } from './presentation'

/** A video/audio/code embed. Resolved server-side (allowlisted providers only) by `src/utilities/embed.ts`. */
export const Embed: Block = withBlockPresentation(
  {
    slug: 'embed',
    labels: {
      singular: 'Embed',
      plural: 'Embeds',
    },
    fields: [
      {
        name: 'url',
        type: 'text',
        label: 'URL',
        admin: {
          description:
            'Paste a YouTube, Vimeo, Spotify, SoundCloud or CodePen link. Anything else (and X/Twitter) is shown as a plain link.',
        },
        validate: (value: string | null | undefined) => {
          if (!value) return true
          try {
            const url = new URL(value)
            return url.protocol === 'https:' || url.protocol === 'http:' || 'Enter a full http(s) URL.'
          } catch {
            return 'Enter a full http(s) URL.'
          }
        },
      },
      {
        name: 'caption',
        type: 'text',
        label: 'Caption',
      },
      {
        name: 'aspect',
        type: 'select',
        label: 'Aspect ratio',
        defaultValue: '16:9',
        options: [
          { label: '16:9', value: '16:9' },
          { label: '4:3', value: '4:3' },
          { label: '1:1', value: '1:1' },
          { label: 'Auto (provider height)', value: 'auto' },
        ],
      },
    ],
  },
  'Media',
)

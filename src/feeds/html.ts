import { JSDOM } from 'jsdom'
import { convertHTMLToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import type { SerializedEditorState } from 'lexical'
import type { SanitizedConfig } from 'payload'
import sanitizeHtml from 'sanitize-html'

const ALLOWED_TAGS = [
  'a',
  'blockquote',
  'br',
  'code',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'li',
  'ol',
  'p',
  'pre',
  'strong',
  'b',
  'ul',
]

function resolveUrl(value: string, base: string | null): string | null {
  try {
    const url = new URL(value, base ?? undefined)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

/**
 * Cleans HTML from a feed. Keeps basic text structure and links only: scripts, iframes, styles,
 * event handlers, inline images and non-http(s) links are dropped. Relative links become absolute
 * against `baseUrl`; links open with rel="noopener nofollow".
 */
export function sanitizeFeedHtml(html: string, baseUrl: string | null = null): string {
  const nonTextTags = ['script', 'style', 'textarea', 'option', 'noscript', 'iframe', 'object', 'embed', 'svg', 'math', 'template']
  // Pass 1: links with an unusable href (javascript:, data:, ...) become <span>s. sanitize-html cannot
  // drop a transformed tag in the same pass without mismatching its closing tag, hence the second pass.
  const first = sanitizeHtml(html, {
    allowedAttributes: { a: ['href', 'rel', 'title'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedTags: [...ALLOWED_TAGS, 'span'],
    disallowedTagsMode: 'discard',
    nonTextTags,
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href ? resolveUrl(attribs.href, baseUrl) : null
        if (!href) return { attribs: {}, tagName: 'span' }
        const next: Record<string, string> = { href, rel: 'noopener nofollow' }
        if (attribs.title) next.title = attribs.title
        return { attribs: next, tagName }
      },
    },
  })
  // Pass 2: remove the spans, keeping their text.
  return sanitizeHtml(first, {
    allowedAttributes: { a: ['href', 'rel', 'title'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedTags: ALLOWED_TAGS,
    disallowedTagsMode: 'discard',
    nonTextTags,
  }).trim()
}

/** Image URLs found in HTML (`<img src>`, first `srcset` entry as a fallback), absolute http(s), in document order. */
export function extractImageUrls(html: string, baseUrl: string | null = null): string[] {
  const urls: string[] = []
  const tags = html.match(/<img\b[^>]*>/gi) ?? []
  for (const tag of tags) {
    const src = /\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag)
    const srcset = /\ssrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag)
    const raw = (src?.[1] ?? src?.[2] ?? src?.[3] ?? '').trim() || ((srcset?.[1] ?? srcset?.[2] ?? '').split(',')[0] ?? '').trim().split(/\s+/)[0]
    const url = raw ? resolveUrl(raw.replace(/&amp;/g, '&'), baseUrl) : null
    if (url && !urls.includes(url)) urls.push(url)
  }
  return urls
}

/** Visible text of an HTML fragment, whitespace collapsed. */
export function htmlToText(html: string): string {
  return sanitizeHtml(html, { allowedAttributes: {}, allowedTags: [], nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript', 'iframe'] })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Plain-text excerpt cut at a word boundary. */
export function makeExcerpt(html: string, maxLength: number): string {
  const text = htmlToText(html)
  if (text.length <= maxLength) return text
  const cut = text.slice(0, Math.max(maxLength - 1, 1))
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s.,;:!?-]+$/, '')}…`
}

/** Sanitised HTML to a Lexical editor state, using the same editor config the post body fields use. */
export async function htmlToLexical(html: string, config: SanitizedConfig): Promise<SerializedEditorState> {
  const editorConfig = await editorConfigFactory.default({ config })
  return convertHTMLToLexical({ editorConfig, html, JSDOM }) as unknown as SerializedEditorState
}

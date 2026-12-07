/** Pure helpers for the dashboard Quick Draft widget. */

type LexicalText = { detail: 0; format: 0; mode: 'normal'; style: ''; text: string; type: 'text'; version: 1 }
type LexicalParagraph = {
  children: LexicalText[]
  direction: 'ltr'
  format: ''
  indent: 0
  textFormat: 0
  type: 'paragraph'
  version: 1
}

export type LexicalRoot = {
  root: {
    children: LexicalParagraph[]
    direction: 'ltr'
    format: ''
    indent: 0
    type: 'root'
    version: 1
  }
}

/** Plain text to a Lexical document: one paragraph per blank-line separated chunk. */
export function textToLexical(text: string): LexicalRoot {
  const chunks = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)

  return {
    root: {
      children: chunks.map((chunk) => ({
        children: [{ detail: 0, format: 0, mode: 'normal', style: '', text: chunk, type: 'text', version: 1 }],
        direction: 'ltr',
        format: '',
        indent: 0,
        textFormat: 0,
        type: 'paragraph',
        version: 1,
      })),
      direction: 'ltr',
      format: '',
      indent: 0,
      type: 'root',
      version: 1,
    },
  }
}

export type QuickDraftInput = { body: string; slug?: string; title: string }

/** Reads the form fields. The title falls back to "Untitled" when only a body was typed; nothing at all is rejected. */
export function parseQuickDraft(form: { get(name: string): unknown }): QuickDraftInput | null {
  const text = (name: string) => {
    const value = form.get(name)
    return typeof value === 'string' ? value.trim() : ''
  }
  const title = text('title')
  const body = text('body')
  if (!title && !body) return null
  const slug = text('slug')
  return { body, ...(slug ? { slug } : {}), title: title || 'Untitled' }
}

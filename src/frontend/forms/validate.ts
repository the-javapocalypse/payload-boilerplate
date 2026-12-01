/**
 * Server-side validation of a public form submission against the form's own field definitions
 * (the Forms collection from the form-builder plugin). Pure: no Payload, no Next.js.
 */

export type FormFieldDef = {
  blockType: string
  name?: string | null
  label?: string | null
  required?: boolean | null
  options?: { label?: string | null; value?: string | null }[] | null
}

export type SubmissionEntry = { field: string; value: string }

export type ValidationResult = {
  /** Field errors keyed by field name. */
  errors: Record<string, string>
  /** Entries to store (empty optional fields are left out). */
  data: SubmissionEntry[]
}

export const MAX_TEXT_LENGTH = 500
export const MAX_TEXTAREA_LENGTH = 5000

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const NUMBER = /^-?\d+(\.\d+)?$/

/** Field types that carry a value. `message` is display-only. */
const INPUT_TYPES = new Set(['checkbox', 'country', 'date', 'email', 'number', 'radio', 'select', 'state', 'text', 'textarea'])

const labelOf = (field: FormFieldDef) => (field.label || field.name || 'This field').toString()

export function validateSubmission(
  fields: readonly FormFieldDef[],
  values: Record<string, unknown>,
): ValidationResult {
  const errors: Record<string, string> = {}
  const data: SubmissionEntry[] = []

  for (const field of fields) {
    const name = field.name
    if (!name || !INPUT_TYPES.has(field.blockType)) continue
    const raw = values[name]

    if (field.blockType === 'checkbox') {
      const checked = raw === true || raw === 'true' || raw === 'on' || raw === '1'
      if (field.required && !checked) errors[name] = `${labelOf(field)} must be checked.`
      else data.push({ field: name, value: checked ? 'true' : 'false' })
      continue
    }

    const value = typeof raw === 'string' ? raw.trim() : ''
    if (!value) {
      if (field.required) errors[name] = `${labelOf(field)} is required.`
      continue
    }

    const limit = field.blockType === 'textarea' ? MAX_TEXTAREA_LENGTH : MAX_TEXT_LENGTH
    if (value.length > limit) {
      errors[name] = `${labelOf(field)} can be up to ${limit} characters.`
      continue
    }
    if (field.blockType === 'email' && !EMAIL.test(value)) {
      errors[name] = 'That email address does not look right.'
      continue
    }
    if (field.blockType === 'number' && !NUMBER.test(value)) {
      errors[name] = `${labelOf(field)} must be a number.`
      continue
    }
    if (field.blockType === 'select' || field.blockType === 'radio') {
      const allowed = (field.options ?? []).map((option) => option.value)
      if (!allowed.includes(value)) {
        errors[name] = `Choose one of the listed options for ${labelOf(field)}.`
        continue
      }
    }
    data.push({ field: name, value })
  }

  return { data, errors }
}

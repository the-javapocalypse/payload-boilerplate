import { describe, expect, it } from 'vitest'

import { signFormToken, verifyFormToken } from '@/frontend/antispam'
import { safeRedirect } from '@/frontend/forms/submit'
import { validateSubmission, type FormFieldDef } from '@/frontend/forms/validate'

const fields: FormFieldDef[] = [
  { blockType: 'text', label: 'Name', name: 'name', required: true },
  { blockType: 'email', label: 'Email', name: 'email', required: true },
  { blockType: 'textarea', label: 'Message', name: 'message' },
  { blockType: 'number', label: 'Guests', name: 'guests' },
  {
    blockType: 'select',
    label: 'Topic',
    name: 'topic',
    options: [
      { label: 'Hello', value: 'hello' },
      { label: 'Press', value: 'press' },
    ],
  },
  { blockType: 'checkbox', label: 'Agree', name: 'agree', required: true },
  { blockType: 'message', label: null },
]

const valid = { agree: 'true', email: 'a@b.co', name: 'Ann' }

describe('validateSubmission', () => {
  it('accepts valid data and leaves out empty optional fields', () => {
    const { data, errors } = validateSubmission(fields, { ...valid, message: '  ' })
    expect(errors).toEqual({})
    expect(data).toEqual([
      { field: 'name', value: 'Ann' },
      { field: 'email', value: 'a@b.co' },
      { field: 'agree', value: 'true' },
    ])
  })

  it('reports missing required fields and an unchecked required checkbox', () => {
    const { errors } = validateSubmission(fields, { name: ' ' })
    expect(Object.keys(errors).sort()).toEqual(['agree', 'email', 'name'])
    expect(errors.name).toMatch(/required/)
  })

  it('checks email, number and select values', () => {
    const { errors } = validateSubmission(fields, { ...valid, email: 'nope', guests: 'many', topic: 'spam' })
    expect(Object.keys(errors).sort()).toEqual(['email', 'guests', 'topic'])
    expect(validateSubmission(fields, { ...valid, guests: '3.5', topic: 'press' }).errors).toEqual({})
  })

  it('enforces length limits and ignores unknown values', () => {
    expect(validateSubmission(fields, { ...valid, name: 'x'.repeat(501) }).errors.name).toMatch(/500/)
    const { data } = validateSubmission(fields, { ...valid, injected: 'x' })
    expect(data.some((entry) => entry.field === 'injected')).toBe(false)
  })

  it('stores an unchecked optional checkbox as false', () => {
    const optional: FormFieldDef[] = [{ blockType: 'checkbox', name: 'news' }]
    expect(validateSubmission(optional, {}).data).toEqual([{ field: 'news', value: 'false' }])
  })
})

describe('form anti-spam token and redirect', () => {
  const t0 = 1_700_000_000_000

  it('binds the token to its scope and id', () => {
    const token = signFormToken('form-builder', 3, t0, 's')
    expect(verifyFormToken('form-builder', 3, token, { now: t0 + 4000, secret: 's' })).toMatchObject({ ok: true })
    expect(verifyFormToken('form-builder', 4, token, { now: t0 + 4000, secret: 's' })).toMatchObject({ ok: false })
    expect(verifyFormToken('comment-form', 3, token, { now: t0 + 4000, secret: 's' })).toMatchObject({ ok: false })
    expect(verifyFormToken('form-builder', 3, token, { now: t0 + 500, secret: 's' })).toEqual({ ok: false, reason: 'tooFast' })
  })

  it('only follows same-site paths and http(s) URLs', () => {
    expect(safeRedirect('/thanks')).toBe('/thanks')
    expect(safeRedirect('//evil.test')).toBeUndefined()
    expect(safeRedirect('javascript:alert(1)')).toBeUndefined()
    expect(safeRedirect('https://example.test/x')).toBe('https://example.test/x')
  })
})

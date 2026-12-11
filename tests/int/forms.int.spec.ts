import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { signFormToken } from '@/frontend/antispam'
import { FORM_TOKEN_SCOPE, submitForm } from '@/frontend/forms/submit'

let payload: Payload
let formId: string
const created = { forms: [] as string[], submissions: [] as string[] }
let ipCounter = 0
const freshIp = () => `203.0.113.${(ipCounter += 1)}`
const NOW = Date.now()

const values = { email: 'reader@example.test', message: 'Hello there', name: 'Reader' }
const token = () => signFormToken(FORM_TOKEN_SCOPE, formId, NOW - 10_000)

const storedFor = async () =>
  payload.count({ collection: 'form-submissions', overrideAccess: true, where: { form: { equals: formId } } })

describe('form builder submissions', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const form = await payload.create({
      collection: 'forms',
      data: {
        confirmationMessage: {
          root: {
            children: [{ children: [{ text: 'Thanks', type: 'text', version: 1 }], type: 'paragraph', version: 1 }],
            direction: 'ltr',
            format: '',
            indent: 0,
            type: 'root',
            version: 1,
          },
        },
        confirmationType: 'message',
        fields: [
          { blockType: 'text', label: 'Name', name: 'name', required: true },
          { blockType: 'email', label: 'Email', name: 'email', required: true },
          { blockType: 'textarea', label: 'Message', name: 'message', required: true },
        ],
        title: 'int-test-form',
      } as never,
      overrideAccess: true,
    })
    formId = form.id
    created.forms.push(form.id)
  })

  afterAll(async () => {
    for (const row of (await payload.find({ collection: 'form-submissions', limit: 100, overrideAccess: true, where: { form: { equals: formId } } })).docs) {
      await payload.delete({ collection: 'form-submissions', id: row.id, overrideAccess: true }).catch(() => undefined)
    }
    for (const id of created.forms) await payload.delete({ collection: 'forms', id, overrideAccess: true }).catch(() => undefined)
  })

  it('stores a valid submission', async () => {
    const result = await submitForm(payload, { formId, token: token(), values }, { ip: freshIp(), now: NOW })
    expect(result).toMatchObject({ ok: true, outcome: 'stored' })
    const rows = await payload.find({ collection: 'form-submissions', overrideAccess: true, where: { form: { equals: formId } } })
    expect(rows.docs).toHaveLength(1)
    expect(rows.docs[0].submissionData).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'name', value: 'Reader' })]),
    )
  })

  it('rejects a missing required field and stores nothing', async () => {
    const before = (await storedFor()).totalDocs
    const result = await submitForm(
      payload,
      { formId, token: token(), values: { ...values, name: '' } },
      { ip: freshIp(), now: NOW },
    )
    expect(result.ok).toBe(false)
    expect(result.errors?.name).toMatch(/required/)
    expect((await storedFor()).totalDocs).toBe(before)
  })

  it('rejects a missing, forged or too-fast token', async () => {
    const ctx = () => ({ ip: freshIp(), now: NOW })
    expect((await submitForm(payload, { formId, values }, ctx())).ok).toBe(false)
    expect((await submitForm(payload, { formId, token: 'x.y', values }, ctx())).ok).toBe(false)
    const fast = signFormToken(FORM_TOKEN_SCOPE, formId, NOW - 500)
    expect((await submitForm(payload, { formId, token: fast, values }, ctx())).ok).toBe(false)
  })

  it('fakes success for a honeypot hit and stores nothing', async () => {
    const before = (await storedFor()).totalDocs
    const result = await submitForm(
      payload,
      { formId, honeypot: 'http://spam.test', token: token(), values },
      { ip: freshIp(), now: NOW },
    )
    expect(result).toMatchObject({ ok: true, outcome: 'dropped' })
    expect((await storedFor()).totalDocs).toBe(before)
  })

  it('rate limits by IP', async () => {
    const ip = freshIp()
    for (let i = 0; i < 5; i += 1) {
      expect((await submitForm(payload, { formId, token: token(), values }, { ip, now: NOW })).ok).toBe(true)
    }
    const limited = await submitForm(payload, { formId, token: token(), values }, { ip, now: NOW })
    expect(limited.ok).toBe(false)
    expect(limited.message).toMatch(/too fast/)
  })

  it('refuses an unknown form', async () => {
    expect((await submitForm(payload, { formId: '64f0000000000000000fffff', token: token(), values }, { ip: freshIp(), now: NOW })).ok).toBe(false)
  })

  it('keeps submissions and forms away from anonymous callers', async () => {
    await expect(payload.find({ collection: 'form-submissions', overrideAccess: false })).rejects.toThrow()
    await expect(payload.find({ collection: 'forms', overrideAccess: false })).rejects.toThrow()
    await expect(
      payload.create({
        collection: 'form-submissions',
        data: { form: formId, submissionData: [{ field: 'name', value: 'x' }] },
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })
})

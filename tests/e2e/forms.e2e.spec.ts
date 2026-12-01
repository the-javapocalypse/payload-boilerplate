import { test, expect } from '@playwright/test'

import { testUser } from '../helpers/seedUser'

const lexical = (text: string) => ({
  root: {
    children: [{ children: [{ text, type: 'text', version: 1 }], type: 'paragraph', version: 1 }],
    direction: 'ltr',
    format: '',
    indent: 0,
    type: 'root',
    version: 1,
  },
})

test.describe('Forms', () => {
  test('a visitor submits a form block and the submission is stored', async ({ page, request }) => {
    const stamp = Date.now()
    const slug = `e2e-form-page-${stamp}`
    const marker = `e2e-form-marker-${stamp}`
    let formId: number | null = null
    let pageId: number | null = null

    const login = await request.post('/api/users/login', { data: testUser })
    expect(login.ok()).toBeTruthy()

    try {
      const form = await request.post('/api/forms', {
        data: {
          confirmationMessage: lexical('e2e thanks, got it'),
          confirmationType: 'message',
          fields: [
            { blockType: 'text', label: 'Name', name: 'name', required: true },
            { blockType: 'email', label: 'Email', name: 'email', required: true },
            { blockType: 'textarea', label: 'Message', name: 'message', required: true },
          ],
          submitButtonLabel: 'Send it',
          title: `e2e-form-${stamp}`,
        },
      })
      expect(form.ok()).toBeTruthy()
      formId = (await form.json()).doc.id

      const created = await request.post('/api/pages', {
        data: {
          _status: 'published',
          layout: [{ blockType: 'formBlock', form: formId, intro: 'Say hello.' }],
          slug,
          title: `e2e form page ${stamp}`,
        },
      })
      expect(created.ok()).toBeTruthy()
      pageId = (await created.json()).doc.id

      await page.goto(`/${slug}`)
      await page.waitForLoadState('networkidle')
      // The form refuses submissions faster than 3 seconds after it was rendered.
      await page.waitForTimeout(3500)

      await page.getByRole('button', { name: 'Send it' }).click()
      await expect(page.getByRole('alert').first()).toBeVisible({ timeout: 15_000 })

      await page.getByLabel(/^Name/).fill('E2E Visitor')
      await page.getByLabel(/^Email/).fill('e2e-visitor@example.test')
      await page.getByLabel(/^Message/).fill(marker)
      await page.getByRole('button', { name: 'Send it' }).click()
      await expect(page.getByText('e2e thanks, got it')).toBeVisible({ timeout: 15_000 })

      const found = await request.get(
        `/api/form-submissions?where[form][equals]=${formId}&depth=0&limit=5&overrideAccess=false`,
      )
      expect(found.ok()).toBeTruthy()
      const docs = (await found.json()).docs
      expect(JSON.stringify(docs)).toContain(marker)
    } finally {
      if (formId != null) {
        const subs = await request.get(`/api/form-submissions?where[form][equals]=${formId}&depth=0&limit=50`)
        if (subs.ok()) {
          for (const row of (await subs.json()).docs ?? []) await request.delete(`/api/form-submissions/${row.id}`)
        }
      }
      if (pageId != null) await request.delete(`/api/pages/${pageId}?trash=true`)
      if (formId != null) await request.delete(`/api/forms/${formId}`)
    }
  })
})

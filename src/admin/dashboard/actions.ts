'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@/payload.config'

import { parseQuickDraft, textToLexical } from './quickDraft'

/** Dashboard Quick Draft: creates a draft post authored by the signed-in user, under that user's access. */
export async function createQuickDraft(formData: FormData): Promise<void> {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) redirect('/admin/login')

  const input = parseQuickDraft(formData)
  if (!input) redirect('/admin?quickDraft=empty')

  const post = await payload.create({
    collection: 'posts',
    data: {
      author: user.id,
      layout: input.body
        ? [{ blockType: 'text', content: textToLexical(input.body) } as never]
        : [],
      title: input.title,
      ...(input.slug ? { slug: input.slug } : {}),
    },
    depth: 0,
    draft: true,
    overrideAccess: false,
    user,
  })

  redirect(`/admin?quickDraft=${post.id}`)
}

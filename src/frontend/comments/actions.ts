'use server'

import { cookies, headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { postUnlockCookieName, verifyPostUnlock } from '@/utilities/postPassword'

import { submitComment, type CommentResult } from './submit'

export type CommentFormState = CommentResult | null

const text = (data: FormData, key: string) => {
  const value = data.get(key)
  return typeof value === 'string' ? value : ''
}

/** Client IP from the proxy headers. Only meaningful behind a trusted proxy; hashed before storing. */
function clientIp(h: Headers): string | null {
  const forwarded = h.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || h.get('x-real-ip') || null
}

/** Server action behind the public comment form (works without JavaScript through `useActionState`). */
export async function submitCommentAction(_prev: CommentFormState, formData: FormData): Promise<CommentResult> {
  const payload = await getPayload({ config: await config })
  const h = await headers()
  const { user } = await payload.auth({ headers: h })
  const postId = Number(text(formData, 'postId'))
  if (!Number.isInteger(postId)) return { message: 'This post is not open for comments.', ok: false }

  let postUnlocked = false
  const post = await payload
    .findByID({ collection: 'posts', depth: 0, id: postId, overrideAccess: true })
    .catch(() => null)
  if (post?.visibility === 'password' && post.password) {
    postUnlocked = verifyPostUnlock(post.id, post.password, (await cookies()).get(postUnlockCookieName(post.id))?.value)
  }

  const parent = text(formData, 'parent')
  const result = await submitComment(
    payload,
    {
      body: text(formData, 'body'),
      email: text(formData, 'email'),
      honeypot: text(formData, 'website_url_confirm'),
      name: text(formData, 'name'),
      parentId: parent ? Number(parent) : null,
      postId,
      token: text(formData, 'token'),
      url: text(formData, 'url'),
    },
    {
      ip: clientIp(h),
      postUnlocked,
      user: user ? { displayName: user.displayName, email: user.email, id: user.id, role: user.role } : null,
      userAgent: h.get('user-agent'),
    },
  )

  if (result.ok && result.outcome === 'approved' && post) revalidatePath(`/posts/${post.slug}`)
  return result
}

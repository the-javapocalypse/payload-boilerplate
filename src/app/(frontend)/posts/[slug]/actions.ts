'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'

import { clientIp } from '@/frontend/antispam'
import config from '@/payload.config'
import { passwordMatches, postUnlockCookieName, signPostUnlock, unlockAttemptAllowed } from '@/utilities/postPassword'

/** Checks the entered password; on success sets an httpOnly cookie scoped to this post only. */
export async function unlockPost(postId: number, slug: string, formData: FormData): Promise<void> {
  const entered = String(formData.get('password') ?? '')
  const payload = await getPayload({ config: await config })
  const post = await payload.findByID({
    collection: 'posts',
    depth: 0,
    id: postId,
    overrideAccess: true,
  })
  const path = `/posts/${encodeURIComponent(post.slug)}`

  const ip = clientIp(await headers())
  const throttled = !unlockAttemptAllowed(`${post.id}:${ip ?? 'shared'}`, ip ? 10 : 100)

  if (
    throttled ||
    post.slug !== slug ||
    post._status !== 'published' ||
    post.visibility !== 'password' ||
    !post.password ||
    !passwordMatches(entered, post.password)
  ) {
    redirect(`${path}?locked=1`)
  }

  const store = await cookies()
  store.set(postUnlockCookieName(post.id), signPostUnlock(post.id, post.password), {
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 7,
    path,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  })
  redirect(path)
}

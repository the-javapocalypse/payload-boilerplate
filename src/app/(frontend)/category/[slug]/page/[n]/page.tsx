import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { ArchiveRoute, archiveMetadata } from '@/frontend/ArchiveRoute'
import { parsePageNumber } from '@/utilities/archives'

type Args = { params: Promise<{ n: string; slug: string }> }

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { n, slug } = await params
  return archiveMetadata({ kind: 'category', slug }, parsePageNumber(n) ?? 1)
}

export default async function Page({ params }: Args) {
  const { n, slug } = await params
  const page = parsePageNumber(n)
  if (page === null) notFound()
  return <ArchiveRoute explicitPageOne={page === 1} page={page} request={{ kind: 'category', slug }} />
}

import type { Metadata } from 'next'

import { ArchiveRoute, archiveMetadata } from '@/frontend/ArchiveRoute'

type Args = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { slug } = await params
  return archiveMetadata({ kind: 'tag', slug }, 1)
}

export default async function Page({ params }: Args) {
  const { slug } = await params
  return <ArchiveRoute page={1} request={{ kind: 'tag', slug }} />
}

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { ArchiveRoute, archiveMetadata } from '@/frontend/ArchiveRoute'
import { CatchAll, catchAllMetadata } from '@/frontend/CatchAll'
import { dateRouteTarget } from '@/frontend/dateArchiveTarget'
import { parsePageNumber } from '@/utilities/archives'

type Args = {
  params: Promise<{ month: string; n: string; year: string }>
  searchParams: Promise<{ category?: string; id?: string | string[]; tag?: string }>
}

export async function generateMetadata({ params, searchParams }: Args): Promise<Metadata> {
  const { month, n, year } = await params
  if ((await dateRouteTarget(year, month, ['page', n])) === 'page') {
    return catchAllMetadata({
      params: Promise.resolve({ slug: [year, month, 'page', n] }),
      searchParams,
    })
  }
  return archiveMetadata({ kind: 'date', month, year }, parsePageNumber(n) ?? 1)
}

export default async function Page({ params, searchParams }: Args) {
  const { month, n, year } = await params
  if ((await dateRouteTarget(year, month, ['page', n])) === 'page') {
    return CatchAll({ params: Promise.resolve({ slug: [year, month, 'page', n] }), searchParams })
  }
  const page = parsePageNumber(n)
  if (page === null) notFound()
  return <ArchiveRoute explicitPageOne={page === 1} page={page} request={{ kind: 'date', month, year }} />
}

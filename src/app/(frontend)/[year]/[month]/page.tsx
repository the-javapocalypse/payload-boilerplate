import type { Metadata } from 'next'

import { ArchiveRoute, archiveMetadata } from '@/frontend/ArchiveRoute'
import { CatchAll, catchAllMetadata } from '@/frontend/CatchAll'
import { dateRouteTarget } from '@/frontend/dateArchiveTarget'

type Args = {
  params: Promise<{ month: string; year: string }>
  searchParams: Promise<{ category?: string; id?: string | string[]; tag?: string }>
}

// `/<year>/<month>` is a date archive unless it is not a valid month or a page lives at that path.
export async function generateMetadata({ params, searchParams }: Args): Promise<Metadata> {
  const { month, year } = await params
  if ((await dateRouteTarget(year, month)) === 'page') {
    return catchAllMetadata({ params: Promise.resolve({ slug: [year, month] }), searchParams })
  }
  return archiveMetadata({ kind: 'date', month, year }, 1)
}

export default async function Page({ params, searchParams }: Args) {
  const { month, year } = await params
  if ((await dateRouteTarget(year, month)) === 'page') {
    return CatchAll({ params: Promise.resolve({ slug: [year, month] }), searchParams })
  }
  return <ArchiveRoute page={1} request={{ kind: 'date', month, year }} />
}

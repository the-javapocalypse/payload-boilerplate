import type { Metadata } from 'next'

import { CatchAll, catchAllMetadata, type CatchAllArgs } from '@/frontend/CatchAll'

export function generateMetadata(args: CatchAllArgs): Promise<Metadata> {
  return catchAllMetadata(args)
}

export default function CatchAllPage(args: CatchAllArgs) {
  return CatchAll(args)
}

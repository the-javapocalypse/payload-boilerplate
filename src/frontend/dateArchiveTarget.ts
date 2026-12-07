import { resolvePage } from '@/frontend/data/pages'
import { loadChrome } from '@/frontend/data/chrome'
import { parseDateArchive } from '@/utilities/archives'
import { pathFromSegments } from '@/utilities/pages'

/**
 * `/2026/11` could be a date archive or a nested page (parent `2026`, child `11`). A real published
 * page wins over the archive: an editor creating it did so on purpose, and the archive stays
 * reachable by deleting or renaming the page.
 */
export async function dateRouteTarget(
  year: string,
  month: string,
  pageSegments: string[] = [],
): Promise<'archive' | 'page'> {
  if (!parseDateArchive(year, month)) return 'page'
  const { payload } = await loadChrome()
  const path = pathFromSegments([year, month, ...pageSegments])
  return (await resolvePage(path, null, payload, false)) ? 'page' : 'archive'
}

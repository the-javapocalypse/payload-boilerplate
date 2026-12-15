/**
 * Cache policy for files served through `/api/media/file/*` (the bucket is private, so the function is
 * the origin). One day fresh, then a week of stale-while-revalidate: a CDN or browser keeps serving the
 * file without waking the function. Media read access is public, so `public` is correct. A replaced or
 * deleted file can therefore stay visible for up to a day (see docs/operations.md).
 */
export const MEDIA_CACHE_CONTROL = 'public, max-age=86400, stale-while-revalidate=604800'

/**
 * `upload.modifyResponseHeaders` for the media collection. Payload calls it for the local-disk handler and
 * for `@payloadcms/storage-s3` (200, 206 range and 304 responses alike), so video seeking keeps working
 * and only the cache header is added. A 416 (unsatisfiable range: a `Content-Range` that starts with "bytes" and a star) is never
 * cached, and a Cache-Control that something else already set is kept.
 */
export function mediaResponseHeaders({ headers }: { headers: Headers }): Headers {
  if (headers.has('Cache-Control')) return headers
  if (headers.get('Content-Range')?.startsWith('bytes */')) return headers
  headers.set('Cache-Control', MEDIA_CACHE_CONTROL)
  return headers
}

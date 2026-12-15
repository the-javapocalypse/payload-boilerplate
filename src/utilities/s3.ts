import path from 'node:path'

type Env = Record<string, string | undefined>

/**
 * Explicit keys when both are set, otherwise `undefined` so the AWS SDK falls back to its default
 * credential chain (IAM role, shared profile). A bucket with only one of the two keys is a
 * misconfiguration and fails fast instead of surfacing as an opaque signature error.
 */
export function s3Credentials(env: Env = process.env): { accessKeyId: string; secretAccessKey: string } | undefined {
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim()
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim()
  if (accessKeyId && secretAccessKey) return { accessKeyId, secretAccessKey }
  if (env.S3_BUCKET && (accessKeyId || secretAccessKey)) {
    throw new Error('S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must both be set (or both left empty to use the AWS default credentials)')
  }
  return undefined
}

const CONTENT_TYPES: Record<string, string> = {
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.css': 'text/css',
  '.csv': 'text/csv',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
  '.m4a': 'audio/mp4',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.ogg': 'audio/ogg',
  '.otf': 'font/otf',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain',
  '.wav': 'audio/wav',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
  '.zip': 'application/zip',
}

/** Content type by file extension, or `undefined` when unknown (callers skip the file instead of guessing). */
export function contentTypeFor(fileName: string): string | undefined {
  return CONTENT_TYPES[path.extname(fileName).toLowerCase()]
}

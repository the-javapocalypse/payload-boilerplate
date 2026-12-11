/**
 * Uploads every file in ./media to the Vercel Blob store used by the storage plugin, keeping the
 * file name as the blob path (the plugin looks files up by name). Idempotent: existing blobs are overwritten.
 *
 * Usage: BLOB_READ_WRITE_TOKEN=... npx tsx scripts/upload-media-to-blob.ts
 */
import { put } from '@vercel/blob'
import fs from 'node:fs'
import path from 'node:path'

const dir = process.env.MEDIA_DIR || path.resolve(process.cwd(), 'media')
const token = process.env.BLOB_READ_WRITE_TOKEN
if (!token) throw new Error('BLOB_READ_WRITE_TOKEN is not set')

const types: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.avif': 'image/avif' }

async function main() {
  const files = fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile())
  let done = 0
  for (const name of files) {
    await put(name, fs.readFileSync(path.join(dir, name)), {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: types[path.extname(name).toLowerCase()] || 'application/octet-stream',
      token,
    })
    if (++done % 50 === 0) console.log(`${done}/${files.length}`)
  }
  console.log(`Uploaded ${done} files`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

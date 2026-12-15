/**
 * Uploads every file in ./media to the S3 bucket used by the storage plugin, keeping the file name as the
 * object key (the plugin looks files up by name). Re-running is safe: existing objects are overwritten.
 * Files with an unknown extension are skipped with a warning (a wrong content type would make browsers
 * download them instead of showing them); dotfiles and sub-folders are skipped too.
 *
 * Usage: S3_BUCKET=... S3_REGION=... S3_ACCESS_KEY_ID=... S3_SECRET_ACCESS_KEY=... npx tsx scripts/upload-media-to-s3.ts
 * (reads .env automatically; set MEDIA_DIR to upload from another folder)
 */
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { config as loadEnv } from 'dotenv'
import fs from 'node:fs'
import path from 'node:path'

import { contentTypeFor, s3Credentials } from '../src/utilities/s3'

loadEnv()

const dir = process.env.MEDIA_DIR || path.resolve(process.cwd(), 'media')
const bucket = process.env.S3_BUCKET
if (!bucket) throw new Error('S3_BUCKET is not set')

const client = new S3Client({
  credentials: s3Credentials(),
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
  region: process.env.S3_REGION || 'us-east-1',
})

async function main() {
  let done = 0
  const skipped: string[] = []
  const entries = fs.readdirSync(dir)
  for (const name of entries) {
    if (name.startsWith('.') || !fs.statSync(path.join(dir, name)).isFile()) {
      skipped.push(name)
      continue
    }
    const type = contentTypeFor(name)
    if (!type) {
      skipped.push(name)
      console.warn(`skipped (unknown content type): ${name}`)
      continue
    }
    await client.send(new PutObjectCommand({ Body: fs.readFileSync(path.join(dir, name)), Bucket: bucket, ContentType: type, Key: name }))
    if (++done % 50 === 0) console.log(`${done}/${entries.length}`)
  }
  console.log(`Uploaded ${done} files to s3://${bucket}${skipped.length ? `, skipped ${skipped.length}` : ''}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

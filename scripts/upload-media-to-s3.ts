/**
 * Uploads every file in ./media to the S3 bucket used by the storage plugin, keeping the file name as the
 * object key (the plugin looks files up by name). Idempotent: existing objects are overwritten.
 *
 * Usage: S3_BUCKET=... S3_REGION=... S3_ACCESS_KEY_ID=... S3_SECRET_ACCESS_KEY=... npx tsx scripts/upload-media-to-s3.ts
 * (reads .env automatically; set MEDIA_DIR to upload from another folder)
 */
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { config as loadEnv } from 'dotenv'
import fs from 'node:fs'
import path from 'node:path'

loadEnv()

const dir = process.env.MEDIA_DIR || path.resolve(process.cwd(), 'media')
const bucket = process.env.S3_BUCKET
if (!bucket) throw new Error('S3_BUCKET is not set')

const client = new S3Client({
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID || '', secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '' },
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
  region: process.env.S3_REGION || 'us-east-1',
})

const types: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.avif': 'image/avif' }

async function main() {
  const files = fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile())
  let done = 0
  for (const name of files) {
    await client.send(
      new PutObjectCommand({
        Body: fs.readFileSync(path.join(dir, name)),
        Bucket: bucket,
        ContentType: types[path.extname(name).toLowerCase()] || 'application/octet-stream',
        Key: name,
      }),
    )
    if (++done % 50 === 0) console.log(`${done}/${files.length}`)
  }
  console.log(`Uploaded ${done} files to s3://${bucket}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

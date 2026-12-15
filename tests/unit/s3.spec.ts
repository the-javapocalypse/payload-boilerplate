import { describe, expect, it } from 'vitest'

import { contentTypeFor, s3Credentials } from '@/utilities/s3'

describe('s3Credentials', () => {
  it('returns explicit keys when both are set', () => {
    expect(s3Credentials({ S3_ACCESS_KEY_ID: ' id ', S3_BUCKET: 'b', S3_SECRET_ACCESS_KEY: 'secret' })).toEqual({ accessKeyId: 'id', secretAccessKey: 'secret' })
  })

  it('falls back to the AWS default chain when neither key is set', () => {
    expect(s3Credentials({ S3_BUCKET: 'b' })).toBeUndefined()
    expect(s3Credentials({ S3_ACCESS_KEY_ID: '', S3_BUCKET: 'b', S3_SECRET_ACCESS_KEY: '' })).toBeUndefined()
  })

  it('fails fast when a bucket has only one of the two keys', () => {
    expect(() => s3Credentials({ S3_ACCESS_KEY_ID: 'id', S3_BUCKET: 'b' })).toThrow(/both be set/)
    expect(() => s3Credentials({ S3_BUCKET: 'b', S3_SECRET_ACCESS_KEY: 'secret' })).toThrow(/both be set/)
  })

  it('ignores a lone key when no bucket is configured', () => {
    expect(s3Credentials({ S3_ACCESS_KEY_ID: 'id' })).toBeUndefined()
  })
})

describe('contentTypeFor', () => {
  it('maps images, documents, audio and video case-insensitively', () => {
    expect(contentTypeFor('a.JPG')).toBe('image/jpeg')
    expect(contentTypeFor('doc.pdf')).toBe('application/pdf')
    expect(contentTypeFor('clip.mp4')).toBe('video/mp4')
    expect(contentTypeFor('song.mp3')).toBe('audio/mpeg')
    expect(contentTypeFor('font.woff2')).toBe('font/woff2')
  })

  it('returns undefined for unknown extensions', () => {
    expect(contentTypeFor('archive.xyz')).toBeUndefined()
    expect(contentTypeFor('noextension')).toBeUndefined()
  })
})

import type { CollectionConfig, PayloadRequest, UploadFieldSingleValidation } from 'payload'

import { isAdmin, isAdminOrEditor } from '../access'
import { AD_IMAGE_TYPES, AD_VIDEO_TYPES, adImageOnly, adImageOrVideo } from '../utilities/mediaFilters'
import { isHttpUrl } from '../ads/validation'
import { relationId } from './adCreativeFields'
import { serialLookup } from '../utilities/serialLookup'

type Loose = Record<string, unknown> | undefined

const AD_MEDIA_TYPES: readonly string[] = [...AD_IMAGE_TYPES, ...AD_VIDEO_TYPES]

/** MIME type of an upload value (id or populated doc). Null when it cannot be resolved. */
async function mimeTypeOf(value: unknown, req: PayloadRequest): Promise<string | null> {
  if (value && typeof value === 'object' && typeof (value as { mimeType?: unknown }).mimeType === 'string') {
    return (value as { mimeType: string }).mimeType
  }
  const id = relationId(value)
  if (!id) return null
  try {
    const doc = await serialLookup(req, () => req.payload.findByID({ collection: 'media', id, depth: 0, req }))
    return doc?.mimeType ?? null
  } catch {
    return null
  }
}

const validateMedia: UploadFieldSingleValidation = async (value, { req, required }) => {
  if (!value) return required ? 'Choose an image or a video.' : true
  const mime = await mimeTypeOf(value, req)
  if (!mime) return 'This file does not exist.'
  if (!AD_MEDIA_TYPES.includes(mime)) return 'Use a JPEG, PNG, WebP, GIF or AVIF image, or an MP4 or WebM video.'
  return true
}

const validateMobileMedia: UploadFieldSingleValidation = async (value, { req }) => {
  if (!value) return true
  return validateMedia(value, { required: false, req } as never)
}

const validatePoster: UploadFieldSingleValidation = async (value, { req, siblingData }) => {
  if (value) {
    const mime = await mimeTypeOf(value, req)
    if (!mime) return 'This file does not exist.'
    if (!AD_IMAGE_TYPES.includes(mime as never)) return 'The poster must be a JPEG, PNG, WebP, GIF or AVIF image.'
  }
  const mediaMime = await mimeTypeOf((siblingData as Loose)?.media, req)
  const mobileMime = await mimeTypeOf((siblingData as Loose)?.mobileMedia, req)
  if (!value && (mediaMime?.startsWith('video/') || mobileMime?.startsWith('video/'))) {
    return 'A video needs a poster image (shown before it plays).'
  }
  return true
}

export const AdCreatives: CollectionConfig = {
  slug: 'ad-creatives',
  labels: { singular: 'Custom ad', plural: 'Custom ads' },
  admin: {
    group: 'Ads',
    description:
      'Your own image or video ads. Choose where they appear on each ad placement, ad slot block, in-article ads or interstitial.',
    useAsTitle: 'name',
    defaultColumns: ['name', 'enabled', 'slotTypes', 'startAt', 'endAt'],
    listSearchableFields: ['name', 'clickUrl'],
  },
  access: {
    // Not public: disabled and scheduled creatives must not leak. The site reads them through the Local API.
    read: isAdminOrEditor,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  fields: [
    { name: 'name', type: 'text', required: true, admin: { description: 'Internal name, also shown in ad reports.' } },
    { name: 'enabled', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' } },
    {
      name: 'media',
      label: 'Image or video',
      type: 'upload',
      relationTo: 'media',
      required: true,
      filterOptions: adImageOrVideo,
      validate: validateMedia,
      admin: { description: 'JPEG, PNG, WebP, GIF or AVIF image, or an MP4 or WebM video (up to 50 MB). Videos play muted and loop, and can be paused.' },
    },
    {
      name: 'mobileMedia',
      label: 'Image or video for mobile',
      type: 'upload',
      relationTo: 'media',
      filterOptions: adImageOrVideo,
      validate: validateMobileMedia,
      admin: { description: 'Optional. Used on screens narrower than 992px; otherwise the main file is used.' },
    },
    {
      name: 'poster',
      label: 'Poster image',
      type: 'upload',
      relationTo: 'media',
      filterOptions: adImageOnly,
      validate: validatePoster,
      admin: { description: 'Shown before a video plays. Required when the ad is a video.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'clickUrl',
          label: 'Link',
          type: 'text',
          required: true,
          validate: (value: string | null | undefined) => {
            if (!(value ?? '').trim()) return 'Enter the link.'
            return isHttpUrl(value) ? true : 'Use a full link starting with http:// or https:// (with a host).'
          },
          admin: { description: 'Where a click goes. Must start with http:// or https://.' },
        },
        { name: 'openInNewTab', type: 'checkbox', defaultValue: true },
      ],
    },
    {
      name: 'altText',
      label: 'Alt text',
      type: 'text',
      admin: { description: 'Describes the ad for screen readers. Falls back to the media alt text.' },
    },
    {
      name: 'label',
      type: 'text',
      defaultValue: 'Advertisement',
      admin: { description: 'Small text above the ad, for example "Sponsored by Acme".' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'startAt',
          label: 'Start',
          type: 'date',
          // The site loads a creative into the page up to 10 minutes before its start (cached reads need the lead),
          // so its file URL and link can be seen in the HTML up to 10 minutes early; the browser only shows it from
          // this exact time. A campaign appears on cached pages at most ~5 minutes after that.
          admin: {
            date: { pickerAppearance: 'dayAndTime' },
            description: 'Optional. Not shown before this time. Its data may reach the page up to 10 minutes earlier, but nothing is displayed until the start.',
          },
        },
        {
          name: 'endAt',
          label: 'End',
          type: 'date',
          admin: { date: { pickerAppearance: 'dayAndTime' }, description: 'Optional. Not shown from this time on.' },
          validate: (value: Date | string | null | undefined, { siblingData }: { siblingData: unknown }) => {
            const start = (siblingData as Loose)?.startAt
            if (!value || !start) return true
            const end = new Date(value as string).getTime()
            const begin = new Date(start as string).getTime()
            if (Number.isNaN(end) || Number.isNaN(begin)) return true
            return end > begin ? true : 'The end must be after the start.'
          },
        },
      ],
    },
    {
      name: 'weight',
      type: 'number',
      defaultValue: 1,
      min: 1,
      max: 100,
      admin: { description: 'Relative share when several custom ads are live (1 to 100). A weight of 3 shows three times as often as 1.' },
    },
    {
      name: 'slotTypes',
      label: 'Fits ad formats',
      type: 'relationship',
      relationTo: 'ad-slot-types',
      hasMany: true,
      required: true,
      admin: { description: 'The ad formats this file is made for, for example banner300x250. Positions only offer ads that fit.' },
    },
  ],
}

import type { GlobalConfig, TextFieldSingleValidation } from 'payload'

import { isAdmin } from '../access'
import { imageOnly } from '../utilities/mediaFilters'
import { creativesField, sourceField } from '../collections/adCreativeFields'

/** Comma-separated positive whole numbers, e.g. `1, 3, 9, 12, 15`. Empty is allowed (no in-read ads). */
export const validateInreadPositions: TextFieldSingleValidation = (value) => {
  if (value == null || String(value).trim() === '') return true
  const parts = String(value).split(',').map((part) => part.trim())
  if (parts.every((part) => /^[1-9]\d*$/.test(part))) return true
  return 'Use comma-separated positive whole numbers, for example 1, 3, 9, 12, 15.'
}

const consentChoices = [
  { label: 'Denied', value: 'denied' },
  { label: 'Granted', value: 'granted' },
]

export const AdSettings: GlobalConfig = {
  slug: 'ad-settings',
  label: 'Ad settings',
  access: {
    read: () => true,
    update: isAdmin,
  },
  admin: {
    group: 'Ads',
    description: 'Ad configuration. Nothing is output on the site until ads are enabled. Google Ad Manager (GPT) positions also need the GPT path; custom ads (Ads > Custom ads) do not.',
  },
  fields: [
    {
      name: 'enabled',
      label: 'Enable ads',
      type: 'checkbox',
      defaultValue: false,
      admin: { description: 'Master switch. Ads are on when this is checked. Google positions also need the GPT ad unit path below; custom ads do not. When off, no ad markup and no gpt.js is output.' },
    },
    {
      name: 'gptPath',
      label: 'GPT ad unit path',
      type: 'text',
      admin: { description: 'Needed only for Google Ad Manager positions (without it they show nothing; custom ads still work). Network code and ad unit without a leading slash, e.g. 21817151130/esquire_en.' },
    },
    {
      name: 'enableSingleRequest',
      label: 'Single request mode',
      type: 'checkbox',
      defaultValue: false,
    },
    {
      name: 'lazyLoad',
      label: 'Native GPT lazy load',
      type: 'group',
      fields: [
        { name: 'enabled', type: 'checkbox', defaultValue: true },
        { name: 'fetchMarginPercent', type: 'number', defaultValue: 200, min: 0 },
        { name: 'renderMarginPercent', type: 'number', defaultValue: 0, min: 0 },
        { name: 'mobileScaling', type: 'number', defaultValue: 2, min: 0 },
      ],
    },
    {
      name: 'refresh',
      label: 'Slot refresh',
      type: 'group',
      fields: [
        { name: 'enabled', type: 'checkbox', defaultValue: false },
        { name: 'intervalMs', label: 'Refresh interval (ms)', type: 'number', defaultValue: 30000, min: 1000 },
        { name: 'checkMs', label: 'Visibility check every (ms)', type: 'number', defaultValue: 1000, min: 100 },
        { name: 'max', label: 'Maximum refreshes per slot', type: 'number', defaultValue: 3, min: 0 },
      ],
    },
    {
      name: 'inread',
      label: 'In-article ads',
      type: 'group',
      fields: [
        { name: 'enabled', type: 'checkbox', defaultValue: true },
        {
          name: 'positions',
          type: 'text',
          defaultValue: '1, 3, 9, 12, 15',
          validate: validateInreadPositions,
          admin: { description: 'Show an ad after these content units (comma-separated positive numbers).' },
        },
        {
          name: 'countBlockTypes',
          label: 'Content units that count',
          type: 'select',
          hasMany: true,
          defaultValue: ['paragraph', 'list', 'quote', 'image'],
          options: [
            { label: 'Paragraph', value: 'paragraph' },
            { label: 'List', value: 'list' },
            { label: 'Quote', value: 'quote' },
            { label: 'Image', value: 'image' },
            { label: 'Pull quote', value: 'pullQuote' },
            { label: 'Gallery', value: 'gallery' },
          ],
        },
        { name: 'sticky', label: 'Sticky in-article ads', type: 'checkbox', defaultValue: false },
        sourceField(),
        creativesField('inread'),
      ],
    },
    {
      name: 'interstitial',
      label: 'Interstitial',
      type: 'group',
      fields: [
        sourceField(),
        creativesField('interstitial'),
        { name: 'logo', type: 'upload', relationTo: 'media', filterOptions: imageOnly },
        { name: 'logoAlt', label: 'Logo alt text', type: 'text' },
        { name: 'headerBackground', type: 'text', defaultValue: '#ffd300' },
        {
          name: 'headerText',
          label: 'Header text colour',
          type: 'text',
          defaultValue: '#111111',
          admin: { description: 'Keep at least 4.5:1 contrast against the header background (the default yellow needs a dark colour).' },
        },
        {
          name: 'oncePerSession',
          label: 'Show once per session',
          type: 'checkbox',
          defaultValue: true,
          admin: {
            description:
              'On: a visitor sees the interstitial at most once per browser session (until the tab or browser is closed). Off: it shows on every page view.',
          },
        },
        { name: 'skipSeconds', label: 'Skip notice (seconds)', type: 'number', defaultValue: 5, min: 0 },
        { name: 'autoCloseSeconds', label: 'Auto close after (seconds)', type: 'number', defaultValue: 10, min: 0 },
      ],
    },
    {
      name: 'stickySidebar',
      label: 'Sticky sidebar ads',
      type: 'checkbox',
      defaultValue: true,
    },
    {
      name: 'billboardPullup',
      label: 'Billboard pull-up',
      type: 'group',
      fields: [
        {
          name: 'paths',
          label: 'Paths',
          type: 'textarea',
          admin: { description: 'One path per line, e.g. /. The billboard pushes the page down on these paths.' },
        },
        { name: 'timeoutMs', type: 'number', defaultValue: 5000, min: 0 },
      ],
    },
    {
      name: 'consent',
      label: 'Consent',
      type: 'group',
      fields: [
        {
          name: 'mode',
          type: 'select',
          defaultValue: 'consent-mode-v2',
          options: [
            { label: 'None', value: 'none' },
            { label: 'Google Consent Mode v2', value: 'consent-mode-v2' },
          ],
        },
        { name: 'defaultAdStorage', type: 'select', defaultValue: 'denied', options: consentChoices },
        { name: 'defaultAdUserData', type: 'select', defaultValue: 'denied', options: consentChoices },
        { name: 'defaultAdPersonalization', type: 'select', defaultValue: 'denied', options: consentChoices },
        { name: 'defaultAnalyticsStorage', type: 'select', defaultValue: 'denied', options: consentChoices },
        { name: 'waitForUpdateMs', type: 'number', defaultValue: 500, min: 0 },
        { name: 'nonPersonalizedUntilConsent', type: 'checkbox', defaultValue: true },
      ],
    },
  ],
}

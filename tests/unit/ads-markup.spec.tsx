import '../helpers/nextMocks'

import React from 'react'
import { describe, expect, it } from 'vitest'

import { AdSlot, parseInlineStyle } from '@/ads/AdSlot'
import { AdsScripts, bootstrapScript, GPT_SRC } from '@/ads/AdsScripts'
import { parsePaths, slotSizeCss, toClientConfig } from '@/ads/config'
import { AdsAround, adsProp, withAdsBody, type PageAds } from '@/ads/resolve'
import type { AdsData } from '@/ads/types'
import { slotTypeSeeds } from '@/seedAds'
import { AdSlotBlock } from '@/themes/base/blocks/AdSlot'
import { AdRail, WithAdRail } from '@/themes/base/AdRail'

import { lexical, paragraph, text } from '../helpers/base'
import { parseHtml, renderHtml } from '../helpers/render'

const d = (node: React.ReactNode) => parseHtml(renderHtml(node))

const types = slotTypeSeeds.map((seed, i) => ({ id: `t${i}`, createdAt: '', updatedAt: '', ...seed })) as never[]
const settings = {
  consent: { defaultAdPersonalization: 'denied', defaultAdStorage: 'denied', mode: 'consent-mode-v2', waitForUpdateMs: 700 },
  enabled: true,
  gptPath: '/21817151130/esquire_en',
  inread: { enabled: true, positions: '1, 3', countBlockTypes: ['paragraph'] },
  interstitial: { autoCloseSeconds: 12, headerBackground: '#ffd300', headerText: '#fff', logo: { url: '/m/logo.png' }, logoAlt: 'Logo', skipSeconds: 4 },
  billboardPullup: { paths: '/\n  about\n', timeoutMs: 3000 },
} as never
const data: AdsData = { creatives: {}, googleEnabled: true, placements: [], settings, slotTypes: types }

describe('AdSlot markup', () => {
  it('renders the Esquire structure', () => {
    const doc = d(<AdSlot index="6" style="margin:15px auto;text-align:center" type={{ name: 'banner300x250', role: 'standard' }} />)
    const wrapper = doc.querySelector('.code-block.code-block-6') as HTMLElement
    expect(wrapper.style.margin).toBe('15px auto')
    expect(wrapper.style.textAlign).toBe('center')
    const slot = wrapper.querySelector('div.googleAds') as HTMLElement
    expect(slot.id).toBe('ad-slot-6')
    expect(slot.dataset.index).toBe('6')
    expect(slot.dataset.adtype).toBe('banner300x250')
    expect(slot.dataset.device).toBe('all')
    expect(wrapper.querySelector('.ps-rl')).toBeNull()
  })

  it('wraps in-read slots in .ps-rl and exposes the device', () => {
    const doc = d(<AdSlot device="desktop" index="inread1" type={{ name: 'inread1', role: 'inread' }} />)
    expect(doc.querySelector('.code-block > .ps-rl > .googleAds#ad-slot-inread1')).not.toBeNull()
    expect(doc.querySelector('.googleAds')?.getAttribute('data-device')).toBe('desktop')
  })

  it('marks the interstitial wrapper by role', () => {
    expect(d(<AdSlot index="3" type={{ name: 'banner750x450', role: 'interstitial' }} />).querySelector('.code-block.ads-role-interstitial')).not.toBeNull()
  })

  it('parses inline styles safely', () => {
    expect(parseInlineStyle('margin:15px auto;text-align:center')).toEqual({ margin: '15px auto', textAlign: 'center' })
    expect(parseInlineStyle('background:url(http://x/y.png);color:red;;bad;--gap: 4px')).toEqual({ '--gap': '4px', color: 'red' })
    expect(parseInlineStyle('color:red}</style><script>')).toBeUndefined()
    expect(parseInlineStyle('')).toBeUndefined()
    expect(parseInlineStyle(null)).toBeUndefined()
  })
})

describe('AdSlotBlock', () => {
  const block = (over: Record<string, unknown>) =>
    ({ blockType: 'adSlot', id: 'abc', slotType: { name: 'banner300x250', role: 'standard' }, ...over }) as never

  it('uses the slot index, or b-<block id> when empty', () => {
    expect(d(<AdSlotBlock block={block({ slotIndex: '5' })} blocks={undefined} dropCap={false} index={0} path="layout.0" />).querySelector('#ad-slot-5')).not.toBeNull()
    expect(d(<AdSlotBlock block={block({ slotIndex: '' })} dropCap={false} index={0} path="layout.0" />).querySelector('#ad-slot-b-abc')).not.toBeNull()
  })

  it('renders nothing for an unpopulated slot type', () => {
    expect(renderHtml(<AdSlotBlock block={block({ slotType: 'someid' })} dropCap={false} index={0} path="layout.0" />)).toBe('')
  })
})

describe('config', () => {
  it('builds the client config from settings and slot types', () => {
    const config = toClientConfig(settings, types)
    expect(config.gptPath).toBe('21817151130/esquire_en')
    expect(config.interstitial).toEqual({ autoCloseSeconds: 12, logoAlt: 'Logo', logoUrl: '/m/logo.png', oncePerSession: true, skipSeconds: 4 })
    expect(config.billboardPullup).toEqual({ paths: ['/', '/about'], timeoutMs: 3000 })
    expect(config.slotTypes.banner970x250).toMatchObject({ desktop: [[970, 250]], immediate: true, mobile: [[320, 150]], refreshable: false })
    expect(config.slotTypes.banner320x50).toMatchObject({ desktop: [], immediate: true, refreshable: true, role: 'sticky-footer' })
    expect(config.slotTypes.inread1.desktop).toEqual([[700, 400], [1, 1], [300, 251]])
    expect(config.refresh.enabled).toBe(false)
    expect(config.lazyLoad).toEqual({ enabled: true, fetchMarginPercent: 200, mobileScaling: 2, renderMarginPercent: 0 })
    expect(config.consent.waitForUpdateMs).toBe(700)
    expect(config.consent.nonPersonalizedUntilConsent).toBe(true)
  })

  it('parses billboard paths', () => {
    expect(parsePaths(' /a \r\n\nb\n')).toEqual(['/a', '/b'])
    expect(parsePaths(null)).toEqual([])
  })

  it('emits reserved-size CSS per slot type, a narrow override and the interstitial colours', () => {
    const css = slotSizeCss(types, settings)
    expect(css).toContain(':root{--interstitial-header-bg:#ffd300;--interstitial-header-text:#fff}')
    expect(css).toContain('.googleAds[data-adtype="banner970x250"].gpt-slot-rendered{min-width:970px;min-height:250px}')
    expect(css).toMatch(/@media \(max-width:991px\)\{[^}]*banner970x250"\]\.gpt-slot-rendered\{min-width:320px;min-height:150px\}/)
  })

  it('defaults the interstitial header text to a dark colour that reads on the yellow, and once per session to on', () => {
    expect(slotSizeCss([], {} as never)).toContain('--interstitial-header-text:#111111')
    expect(toClientConfig(settings, types).interstitial.oncePerSession).toBe(true)
    expect(toClientConfig({ interstitial: { oncePerSession: false } } as never, types).interstitial.oncePerSession).toBe(false)
  })

  it('ignores unsafe slot names and colours', () => {
    const css = slotSizeCss([{ minHeight: 5, name: 'x"]{}</style>' }] as never, { interstitial: { headerBackground: 'red;}</style>' } } as never)
    expect(css).not.toContain('</style>')
    expect(css).toContain('--interstitial-header-bg:#ffd300')
  })
})

/** The next/script elements (those with a `strategy` prop) in a rendered element tree. */
function scriptElements(node: React.ReactNode): Array<React.ReactElement<{ src?: string; strategy?: string }>> {
  const found: Array<React.ReactElement<{ src?: string; strategy?: string }>> = []
  const walk = (value: React.ReactNode) => {
    if (Array.isArray(value)) return value.forEach(walk)
    if (!React.isValidElement(value)) return
    const element = value as React.ReactElement<{ children?: React.ReactNode; strategy?: string }>
    if (element.props.strategy) found.push(element)
    walk(element.props.children)
  }
  walk(node)
  return found
}

describe('AdsScripts', () => {
  it('outputs nothing when ads are off', () => {
    expect(renderHtml(<AdsScripts ads={null} isDraft={false} />)).toBe('')
  })

  it('bootstraps googletag and Consent Mode v2 defaults, then loads gpt.js', () => {
    const html = renderHtml(<AdsScripts ads={data} isDraft={false} />)
    expect(html).toContain('window.googletag=window.googletag||{cmd:[]}')
    expect(html).toContain("gtag('consent','default'")
    expect(html).toContain('id="ads-slot-sizes"')
    // next/script injects gpt.js on the client, so it is not in the static markup: inspect the element.
    const script = scriptElements(AdsScripts({ ads: data, isDraft: false }))
    expect(script).toHaveLength(1)
    expect(script[0].props).toMatchObject({ async: true, src: GPT_SRC, strategy: 'afterInteractive' })
  })

  it('has the exact consent default call', () => {
    const script = bootstrapScript(toClientConfig(settings, types))
    expect(script).toContain(
      `gtag('consent','default',{"ad_personalization":"denied","ad_storage":"denied","ad_user_data":"denied","analytics_storage":"denied","wait_for_update":700});`,
    )
    const none = bootstrapScript(toClientConfig({ ...(settings as object), consent: { mode: 'none' } } as never, types))
    expect(none).toContain('window.googletag=window.googletag||{cmd:[]};')
    expect(none).not.toContain('gtag(')
  })

  it('installs window.adsConsent as a queue before gpt.js', () => {
    const script = bootstrapScript(toClientConfig(settings, types))
    expect(script).toContain('window.adsConsent=window.adsConsent||')
    const w: Record<string, unknown> = { dataLayer: undefined }
    new Function('window', 'gtag', script)(w, () => undefined)
    const consent = w.adsConsent as { q: unknown[]; update: (c: unknown) => void }
    consent.update({ ad_storage: 'granted' })
    expect(consent.q).toEqual([{ ad_storage: 'granted' }])
  })

  it('never loads GPT in draft mode', () => {
    const html = renderHtml(<AdsScripts ads={data} isDraft />)
    expect(html).not.toContain('ads-bootstrap')
    expect(scriptElements(AdsScripts({ ads: data, isDraft: true }))).toHaveLength(0)
  })
})

describe('AdRail', () => {
  it('renders aside#secondary.ad-rail', () => {
    const doc = d(<AdRail sidebar={<p>x</p>} />)
    expect(doc.querySelector('aside#secondary.ad-rail p')).not.toBeNull()
  })

  it('WithAdRail renders children untouched without a sidebar and wraps them with one', () => {
    expect(renderHtml(<WithAdRail><p>body</p></WithAdRail>)).toBe('<p>body</p>')
    expect(renderHtml(<WithAdRail ads={{ sidebar: null }}><p>body</p></WithAdRail>)).toBe('<p>body</p>')
    const doc = d(<WithAdRail ads={{ sidebar: <i id="ad" /> }}><p>body</p></WithAdRail>)
    expect(doc.querySelector('.ad-layout > .ad-layout-main > p')).not.toBeNull()
    expect(doc.querySelector('.ad-layout > aside.ad-rail > #ad')).not.toBeNull()
  })
})

describe('route helpers', () => {
  const pageAds = (over: Partial<PageAds> = {}): PageAds => ({
    config: toClientConfig(settings, types),
    data,
    isDraft: false,
    pageType: 'post',
    path: '/posts/a',
    regions: { afterContent: <b id="after" />, interstitial: null, sidebar: <b id="side" />, skin: null, stickyFooter: null, top: <b id="top" /> },
    targeting: { artid: '1', cat: 'a', parent: '', sect: 'a', sub: '', url: '/posts/a' },
    ...over,
  })

  it('adsProp passes only the sidebar, and nothing when ads are off', () => {
    expect(adsProp(null)).toEqual({})
    expect(Object.keys(adsProp(pageAds()))).toEqual(['ads'])
  })

  it('AdsAround renders the children untouched when ads are off', () => {
    expect(renderHtml(<AdsAround ads={null}><p>t</p></AdsAround>)).toBe('<p>t</p>')
  })

  it('AdsAround puts top before and after-content after the template', () => {
    const html = renderHtml(<AdsAround ads={pageAds({ isDraft: true })}><p id="tpl" /></AdsAround>)
    expect(html.indexOf('id="top"')).toBeLessThan(html.indexOf('id="tpl"'))
    expect(html.indexOf('id="tpl"')).toBeLessThan(html.indexOf('id="after"'))
  })

  const body = (n: number) => ({
    layout: [{ blockType: 'text', content: lexical(...Array.from({ length: n }, (_, i) => paragraph(text(`p${i}`)))), id: 't' }],
  })

  it('withAdsBody drops editor ad slots when ads are off, and leaves other blocks alone', () => {
    const doc = { layout: [{ blockType: 'adSlot', id: 'a' }, { blockType: 'text', id: 'b' }] } as never
    expect((withAdsBody(doc, null) as { layout: unknown[] }).layout).toHaveLength(1)
    const clean = { layout: [{ blockType: 'text', id: 'b' }] } as never
    expect(withAdsBody(clean, null)).toBe(clean)
  })

  it('withAdsBody injects in-read slots on request, never in draft mode and never without inread', () => {
    const doc = body(10)
    const injected = withAdsBody(doc as never, pageAds(), { inread: true }) as unknown as { layout: Array<{ blockType: string }> }
    expect(injected.layout.filter((block) => block.blockType === 'adSlot')).toHaveLength(2)
    expect(withAdsBody(doc as never, pageAds())).toBe(doc)
    expect(withAdsBody(doc as never, pageAds({ isDraft: true }), { inread: true })).toBe(doc)
  })

  it('withAdsBody keeps the draft body intact when ads are off (isDraft), so inline-editor layout paths do not shift', () => {
    const doc = { layout: [{ blockType: 'adSlot', id: 'a' }, { blockType: 'text', id: 'b' }] } as never
    expect(withAdsBody(doc, null, { isDraft: true })).toBe(doc)
    expect((withAdsBody(doc, null, { isDraft: false }) as { layout: unknown[] }).layout).toHaveLength(1)
  })

  it('withAdsBody keeps the draft body intact even when it has ad slot blocks', () => {
    const doc = { layout: [{ blockType: 'adSlot', id: 'a' }] } as never
    expect(withAdsBody(doc, pageAds({ isDraft: true }))).toBe(doc)
  })
})

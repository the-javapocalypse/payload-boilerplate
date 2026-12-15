import Script from 'next/script'
import React from 'react'

import { slotSizeCss, toClientConfig } from './config'
import type { AdsData } from './types'

export const GPT_SRC = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js'

/** JSON that is safe inside an inline script. */
const safeJson = (value: unknown) => JSON.stringify(value).split('<').join('\\u003c')

/**
 * Inline bootstrap, run before gpt.js: the `googletag.cmd` queue and, in `consent-mode-v2`, the
 * data layer with the Consent Mode defaults (`wait_for_update` gives a CMP time to answer).
 */
export function bootstrapScript(config: ReturnType<typeof toClientConfig>): string {
  // `adsConsent` is a queue until AdManager starts, so a CMP can call `update` before the first page mounts.
  const lines = [
    'window.googletag=window.googletag||{cmd:[]};',
    'window.adsConsent=window.adsConsent||(function(){var q=[];return{q:q,update:function(c){q.push(c)}}})();',
  ]
  if (config.consent.mode === 'consent-mode-v2') {
    lines.push(
      'window.dataLayer=window.dataLayer||[];',
      'window.gtag=window.gtag||function(){window.dataLayer.push(arguments)};',
      `gtag('consent','default',${safeJson({ ...config.consent.defaults, wait_for_update: config.consent.waitForUpdateMs })});`,
    )
  }
  return lines.join('')
}

/**
 * Root-layout output when ads are on: slot CSS (reserved space, interstitial colours), and, only when
 * Google positions can run (`googleEnabled`, a GPT path is set), the inline bootstrap and gpt.js.
 * Nothing is rendered when `ads` is null, and gpt.js is never loaded in draft mode (editors see
 * placeholders only).
 */
export function AdsScripts({ ads, isDraft }: { ads: AdsData | null; isDraft: boolean }) {
  if (!ads) return null
  const config = toClientConfig(ads.settings, ads.slotTypes)
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: slotSizeCss(ads.slotTypes, ads.settings) }} id="ads-slot-sizes" />
      {isDraft || !ads.googleEnabled ? null : (
        <>
          {/* A plain inline script: it runs while the HTML is parsed, before gpt.js (afterInteractive) loads. */}
          <script dangerouslySetInnerHTML={{ __html: bootstrapScript(config) }} id="ads-bootstrap" />
          <Script async id="ads-gpt" src={GPT_SRC} strategy="afterInteractive" />
        </>
      )}
    </>
  )
}

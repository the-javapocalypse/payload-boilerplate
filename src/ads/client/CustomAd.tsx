'use client'

import { usePathname } from 'next/navigation'
import React, { useCallback, useEffect, useRef, useState } from 'react'

import { trackAdEvent, type AdEventInput } from '@/analytics/client/ads'

import { pickCreative } from '../custom'
import type { AdsClientConfig, CustomAdContext, CustomAdCreative, CustomAdFile } from '../types'
import { buildInterstitial } from './interstitial'
import { interstitialSeen, markInterstitialSeen } from './interstitialSeen'

/** Same breakpoint as the GAM size mapping. */
const DESKTOP_QUERY = '(min-width: 992px)'
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const VIEWABLE_RATIO = 0.5
const VIEWABLE_MS = 1000
const COMPLETE_RATIO = 0.95
const INTERSTITIAL_LOAD_GRACE_MS = 3000
const CLICK_DEDUPE_MS = 1000

export type CustomAdProps = CustomAdContext & {
  /** `data-device` of the slot: CSS hides it on the other device class. */
  device: string
  /** Draft mode: show the picked ad, send no events. */
  draft: boolean
  index: string
  /** Set for the interstitial: the overlay is built around this ad once its media has loaded. */
  interstitial?: AdsClientConfig['interstitial']
  pool: CustomAdCreative[]
}

/** Creatives already shown per group (in-article) on the current page view, so sibling slots differ. */
const claimed = new Map<string, Set<string>>()

type Picked = { status: 'empty' } | { status: 'pending' } | { creative: CustomAdCreative; status: 'ready' }

/**
 * A custom ad position: picks one live creative in the browser (the page and its data are cached, so
 * the schedule and the weighted choice must use the visitor's clock) and renders it. Nothing live:
 * the slot is marked empty and CSS collapses its wrapper. Keyed on the pathname so every client
 * navigation is a new page view with a new pick and new impressions.
 */
export function CustomAd(props: CustomAdProps) {
  const pathname = usePathname()
  return <CustomAdView key={pathname} {...props} />
}

function CustomAdView({ device, draft, group, immediate, index, interstitial, placementKey, pool, region, sizes, slotType }: CustomAdProps) {
  const [picked, setPicked] = useState<Picked>({ status: 'pending' })
  const [wide, setWide] = useState(true)
  const [reduced, setReduced] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const poolRef = useRef(pool)
  const gateRef = useRef({ draft, interstitial })
  useEffect(() => {
    poolRef.current = pool
    gateRef.current = { draft, interstitial }
  })

  useEffect(() => {
    const used = group ? (claimed.get(group) ?? claimed.set(group, new Set()).get(group)!) : undefined
    // `oncePerSession`: an interstitial (Google or custom) already shown in this session means no overlay now.
    const gate = gateRef.current
    const capped = Boolean(gate.interstitial && !gate.draft && interstitialSeen(window, gate.interstitial.oncePerSession))
    const creative = capped ? null : pickCreative(poolRef.current, { avoid: used, now: Date.now(), random: Math.random })
    if (creative) used?.add(creative.id)
    const query = typeof window.matchMedia === 'function' ? window.matchMedia(DESKTOP_QUERY) : null
    const motion = typeof window.matchMedia === 'function' ? window.matchMedia(REDUCED_MOTION_QUERY) : null
    // The pick needs the browser clock, random and matchMedia, so it cannot happen while rendering
    // (the server render and hydration must match): it is an effect on purpose.
    /* eslint-disable react-hooks/set-state-in-effect */
    setWide(query ? query.matches : true)
    setReduced(Boolean(motion?.matches))
    setPicked(creative ? { creative, status: 'ready' } : { status: 'empty' })
    /* eslint-enable react-hooks/set-state-in-effect */
    const onChange = () => setWide(Boolean(query?.matches))
    query?.addEventListener?.('change', onChange)
    return () => {
      if (creative) used?.delete(creative.id)
      query?.removeEventListener?.('change', onChange)
    }
  }, [group])

  const creative = picked.status === 'ready' ? picked.creative : null
  const file: CustomAdFile | null = creative ? (!wide && creative.mobileMedia ? creative.mobileMedia : creative.media) : null
  const mediaType: AdEventInput['mediaType'] = file?.mimeType.startsWith('video/') ? 'video' : 'image'

  const lastClick = useRef(0)
  const track = useCallback(
    (name: AdEventInput['name']) => {
      if (draft || !creative) return
      // A double click (or a click plus its aux click) on one slot is one click.
      if (name === 'ad_click') {
        const at = Date.now()
        if (at - lastClick.current < CLICK_DEDUPE_MS) return
        lastClick.current = at
      }
      trackAdEvent({ creativeId: creative.id, mediaType, name, placementKey, region, slotType })
    },
    [creative, draft, mediaType, placementKey, region, slotType],
  )

  // Interstitial: wait for the media (or a grace period), then show the overlay; that is the impression.
  useEffect(() => {
    if (!interstitial || draft || !creative || !root.current) return
    const element = root.current
    let disposed = false
    let handle: ReturnType<typeof buildInterstitial> = null
    const build = () => {
      if (disposed || handle) return
      handle = buildInterstitial(element, interstitial, window, () => {
        if (!disposed) setDismissed(true)
      })
      if (handle) {
        if (interstitial) markInterstitialSeen(window, interstitial.oncePerSession)
        track('ad_impression')
      }
    }
    const media = element.querySelector('img, video')
    const fallback = setTimeout(build, INTERSTITIAL_LOAD_GRACE_MS)
    const loaded = () => {
      clearTimeout(fallback)
      build()
    }
    if (media instanceof HTMLImageElement && media.complete && media.naturalWidth > 0) loaded()
    else if (media instanceof HTMLVideoElement && media.readyState >= 2) loaded()
    else if (media) {
      const event = media instanceof HTMLVideoElement ? 'loadeddata' : 'load'
      media.addEventListener(event, loaded, { once: true })
      media.addEventListener('error', loaded, { once: true })
    } else loaded()
    return () => {
      disposed = true
      clearTimeout(fallback)
      const closing = handle as { close: () => void } | null
      closing?.close()
      // So a remount (React strict mode) can build the overlay again.
      delete element.closest<HTMLElement>('.code-block')?.dataset.interstitialBuilt
    }
    // `track` changes only with the creative.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creative, draft, interstitial])

  const attributes = {
    className: 'customAd',
    'data-adtype': slotType,
    'data-device': device || 'all',
    'data-index': index,
    'data-state': picked.status === 'empty' && draft ? 'placeholder' : picked.status,
    id: `ad-slot-${index}`,
  }

  if (picked.status === 'pending') return <div {...attributes} />
  if (picked.status === 'empty') {
    return (
      <div {...attributes} ref={root}>
        {draft ? <span className="customAd-placeholder">Custom ad: nothing live right now ({slotType})</span> : null}
      </div>
    )
  }
  if (dismissed || !creative || !file) return <div {...attributes} ref={root} />

  return (
    <div {...attributes} ref={root}>
      <span className="customAd-label">{creative.label}</span>
      <CreativeView
        creative={creative}
        file={file}
        immediate={immediate}
        impressionOn={!interstitial && !draft}
        interstitial={Boolean(interstitial)}
        onEvent={track}
        reduced={reduced}
        sizes={sizes}
      />
    </div>
  )
}

/** Runs `onChange(visible)` while the element is at least half on screen (and the tab is visible). */
function useVisibility(ref: React.RefObject<HTMLElement | null>, onChange: (visible: boolean) => void, enabled: boolean) {
  const callback = useRef(onChange)
  useEffect(() => {
    callback.current = onChange
  })
  useEffect(() => {
    const element = ref.current
    if (!enabled || !element || typeof IntersectionObserver === 'undefined') return
    let onScreen = false
    let last = false
    const emit = () => {
      const visible = onScreen && !document.hidden
      if (visible === last) return
      last = visible
      callback.current(visible)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]
        if (!entry) return
        onScreen = entry.isIntersecting && entry.intersectionRatio >= VIEWABLE_RATIO
        emit()
      },
      { threshold: [0, VIEWABLE_RATIO] },
    )
    observer.observe(element)
    document.addEventListener('visibilitychange', emit)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', emit)
      if (last) callback.current(false)
    }
  }, [enabled, ref])
}

function CreativeView({
  creative,
  file,
  immediate,
  impressionOn,
  interstitial,
  onEvent,
  reduced,
  sizes,
}: {
  creative: CustomAdCreative
  file: CustomAdFile
  immediate: boolean
  /** Count a viewable impression (not for the interstitial, which counts when shown, nor in draft mode). */
  impressionOn: boolean
  interstitial: boolean
  onEvent: (name: AdEventInput['name']) => void
  reduced: boolean
  sizes: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const counted = useRef({ complete: false, impression: false, start: false })
  const [muted, setMuted] = useState(true)
  const [playing, setPlaying] = useState(false)
  // The visitor paused the video (or reduced motion asks for no autoplay): scrolling it back into view must
  // not restart it until they press play (WCAG 2.2.2: moving content needs a pause control).
  const userPaused = useRef(reduced)
  const isVideo = file.mimeType.startsWith('video/')

  // Impression: at least half visible for one continuous second, once per page view.
  useVisibility(
    box,
    (visible) => {
      clearTimeout(timer.current)
      if (!visible || counted.current.impression) return
      timer.current = setTimeout(() => {
        counted.current.impression = true
        onEvent('ad_impression')
      }, VIEWABLE_MS)
    },
    impressionOn,
  )
  useEffect(() => () => clearTimeout(timer.current), [])

  // Video: play while at least half visible, pause below. Never autoplays with reduced motion, and a manual
  // pause is kept until the visitor plays again.
  useVisibility(
    box,
    (visible) => {
      const element = video.current
      if (!element) return
      if (visible) {
        if (!userPaused.current) void element.play?.()?.catch?.(() => undefined)
      } else element.pause?.()
    },
    isVideo && !interstitial,
  )

  // Interstitial video: autoplay as soon as it is shown (unless reduced motion).
  useEffect(() => {
    const element = video.current
    if (!isVideo || !interstitial || userPaused.current || !element) return
    void element.play?.()?.catch?.(() => undefined)
  }, [interstitial, isVideo])

  useEffect(() => {
    if (video.current) video.current.muted = muted
  }, [muted, file.url])

  const onTimeUpdate = () => {
    const element = video.current
    if (!element || counted.current.complete || !(element.duration > 0)) return
    if (element.currentTime / element.duration >= COMPLETE_RATIO) {
      counted.current.complete = true
      onEvent('ad_video_complete')
    }
  }
  const togglePlayback = () => {
    const element = video.current
    if (!element) return
    if (!playing) {
      userPaused.current = false
      void element.play?.()?.catch?.(() => undefined)
    } else {
      userPaused.current = true
      element.pause?.()
    }
  }
  const onPlay = () => {
    setPlaying(true)
    if (counted.current.start) return
    counted.current.start = true
    onEvent('ad_video_start')
  }

  return (
    <div className="customAd-media" ref={box}>
      <a
        className="customAd-link"
        href={creative.clickUrl}
        onAuxClick={(event) => {
          if (event.button === 1) onEvent('ad_click')
        }}
        onClick={() => onEvent('ad_click')}
        rel="sponsored noopener"
        target={creative.openInNewTab ? '_blank' : undefined}
      >
        {isVideo ? (
          <video
            aria-label={creative.alt}
            key={file.url}
            loop
            muted
            onPause={() => setPlaying(false)}
            onPlay={onPlay}
            onTimeUpdate={onTimeUpdate}
            playsInline
            poster={creative.poster?.url}
            preload="metadata"
            ref={video}
          >
            <source src={file.url} type={file.mimeType} />
          </video>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            alt={creative.alt}
            decoding="async"
            height={file.height}
            key={file.url}
            loading={immediate ? 'eager' : 'lazy'}
            sizes={file.srcset ? sizes : undefined}
            src={file.url}
            srcSet={file.srcset}
            width={file.width}
          />
        )}
      </a>
      {isVideo ? (
        <div className="customAd-controls">
          <button
            aria-label={playing ? 'Pause video' : 'Play video'}
            aria-pressed={playing}
            className="customAd-playpause"
            data-playing={playing ? 'true' : 'false'}
            onClick={togglePlayback}
            type="button"
          />
          <button
            aria-label={muted ? 'Unmute' : 'Mute'}
            aria-pressed={!muted}
            className="customAd-sound"
            data-muted={muted ? 'true' : 'false'}
            onClick={() => setMuted((value) => !value)}
            type="button"
          />
        </div>
      ) : null}
    </div>
  )
}

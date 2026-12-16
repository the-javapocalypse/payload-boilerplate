import { deflateSync } from 'node:zlib'

import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test'

import { authedRequest } from '../helpers/session'

/**
 * Ads (Google Ad Manager via GPT). Google is never contacted: every request to the GPT host is
 * answered with a stub that records the googletag calls on `window.__gptCalls`, and every other
 * non-localhost request is aborted. Ads are switched on through the REST API in `beforeAll` and the
 * previous settings are restored in `afterAll`. This file runs in the serial `ads` project (see
 * playwright.config.ts) because it toggles a site-wide setting.
 */

const GPT_HOST = 'securepubads.g.doubleclick.net'
const GPT_PATH = 'test/ads_e2e'
const PARENT = { name: 'E2E ads parent', slug: 'e2e-ap' }
const CHILD = { name: 'E2E ads child', slug: 'e2e-ac' }
const LONG_SLUG = 'e2e-ads-long'
const SHORT_SLUG = 'e2e-ads-short'

/** Served in place of gpt.js. Drains the `googletag.cmd` queue the inline bootstrap created. */
const GPT_STUB = `
(function () {
  var calls = (window.__gptCalls = window.__gptCalls || [])
  var errors = (window.__gptErrors = window.__gptErrors || [])
  var live = {}
  var listeners = []
  var queue = (window.googletag && window.googletag.cmd) || []
  function rec(fn, data) { calls.push(Object.assign({ fn: fn }, data || {})) }
  function pick(mapping) {
    var w = window.innerWidth
    for (var i = 0; i < mapping.length; i++) if (w >= mapping[i][0][0]) return mapping[i][1]
    return []
  }
  function makeSlot(path, sizes, id) {
    var slot = { id: id, mapping: [], sizes: sizes, targeting: {} }
    slot.getSlotElementId = function () { return id }
    slot.defineSizeMapping = function (m) { slot.mapping = m; return slot }
    slot.setCollapseEmptyDiv = function (a, b) { rec('slot.setCollapseEmptyDiv', { id: id, args: [a, b] }); return slot }
    slot.setTargeting = function (k, v) { slot.targeting[k] = v; rec('slot.setTargeting', { id: id, key: k, value: v }); return slot }
    slot.addService = function () { rec('slot.addService', { id: id }); return slot }
    return slot
  }
  var pubads = {
    addEventListener: function (type, cb) { listeners.push(cb); rec('addEventListener', { type: type }); return pubads },
    clearTargeting: function () { rec('clearTargeting'); return pubads },
    enableLazyLoad: function (c) { rec('enableLazyLoad', { config: c }) },
    enableSingleRequest: function () { rec('enableSingleRequest'); return true },
    refresh: function (slots) { rec('refresh', { ids: (slots || []).map(function (s) { return s.id }) }) },
    setPrivacySettings: function (s) { rec('setPrivacySettings', { settings: s }); return pubads },
    setTargeting: function (k, v) { rec('setTargeting', { key: k, value: v }); return pubads },
  }
  var api = {
    cmd: { push: function (fn) { try { fn() } catch (e) { errors.push(String(e && e.message || e)) } return 1 } },
    defineSlot: function (path, sizes, id) {
      if (live[id]) { errors.push('duplicate slot id ' + id); return null }
      var slot = makeSlot(path, sizes, id)
      live[id] = slot
      rec('defineSlot', { id: id, path: path, sizes: sizes })
      return slot
    },
    sizeMapping: function () {
      var entries = []
      var builder = { addSize: function (vp, sizes) { entries.push([vp, sizes]); return builder }, build: function () { return entries } }
      return builder
    },
    destroySlots: function (slots) {
      var ids = (slots || Object.keys(live).map(function (k) { return live[k] })).map(function (s) { return s.id })
      ids.forEach(function (id) { delete live[id] })
      rec('destroySlots', { ids: ids })
      return true
    },
    enableServices: function () { rec('enableServices') },
    pubads: function () { return pubads },
    display: function (id) {
      var slot = live[id]
      if (!slot) { errors.push('display of unknown slot ' + id); return }
      var size = pick(slot.mapping)
      rec('display', { id: id, size: size })
      if (!window.__gptRender) return
      // Optional creative: a coloured iframe of the first allowed size, so layouts can be seen.
      var el = document.getElementById(id)
      var first = size[0] || slot.sizes[0]
      if (!el || !first) return
      var frame = document.createElement('iframe')
      frame.width = String(first[0]); frame.height = String(first[1])
      frame.style.cssText = 'border:0;display:block;margin:0 auto;max-width:100%'
      frame.srcdoc = '<body style="margin:0;display:flex;align-items:center;justify-content:center;background:#c2410c;color:#fff;font:600 14px system-ui;height:100vh">' + id + ' ' + first[0] + 'x' + first[1] + '</body>'
      el.appendChild(frame)
      setTimeout(function () { listeners.forEach(function (cb) { cb({ isEmpty: false, slot: slot }) }) }, 0)
    },
  }
  window.googletag = api
  window.__gptLive = function () { return Object.keys(live) }
  queue.forEach(function (fn) { api.cmd.push(fn) })
})()
`

type Call = {
  fn: string
  id?: string
  ids?: string[]
  key?: string
  sizes?: number[][]
  size?: number[]
  value?: unknown
}

const test = base.extend({
  page: async ({ page }, provide) => {
    await page.context().route(/^https?:\/\//, async (route) => {
      const url = new URL(route.request().url())
      if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return route.continue()
      if (url.hostname === GPT_HOST) {
        return route.fulfill({ body: GPT_STUB, contentType: 'application/javascript', status: 200 })
      }
      return route.abort()
    })
    await provide(page)
  },
})

const calls = (page: Page): Promise<Call[]> =>
  page.evaluate(() => (window as unknown as { __gptCalls?: Call[] }).__gptCalls ?? [])
const errorsOf = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { __gptErrors?: string[] }).__gptErrors ?? [])
const liveIds = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { __gptLive?: () => string[] }).__gptLive?.() ?? [])
const domIds = (page: Page): Promise<string[]> =>
  page.evaluate(() => Array.from(document.querySelectorAll('.googleAds')).map((el) => el.id))

const ids = (...names: string[]) => names.map((name) => `ad-slot-${name}`).sort()

/** Waits until GPT has displayed exactly `expected` slots (ids sorted) since the last `reset`. */
async function expectDisplayed(page: Page, expected: string[]) {
  await expect
    .poll(async () => (await calls(page)).filter((c) => c.fn === 'display').map((c) => c.id as string).sort(), {
      message: 'displayed slots',
      timeout: 30_000,
    })
    .toEqual(expected)
}

/** The page-level targeting of the most recent route (calls after the last `clearTargeting`). */
async function lastTargeting(page: Page): Promise<Record<string, unknown>> {
  const all = await calls(page)
  const start = all.map((c) => c.fn).lastIndexOf('clearTargeting')
  const out: Record<string, unknown> = {}
  for (const call of all.slice(start + 1)) if (call.fn === 'setTargeting') out[call.key as string] = call.value
  return out
}

const paragraphs = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => ({
    children: [{ detail: 0, format: 0, mode: 'normal', style: '', text: `${prefix} paragraph ${index + 1}.`, type: 'text', version: 1 }],
    direction: 'ltr',
    format: '',
    indent: 0,
    type: 'paragraph',
    version: 1,
  }))

const textBlock = (prefix: string, count: number) => ({
  blockType: 'text',
  content: { root: { children: paragraphs(prefix, count), direction: 'ltr', format: '', indent: 0, type: 'root', version: 1 } },
})

type Created = { collection: string; id: string }

test.describe('Ads (stubbed GPT)', () => {
  test.describe.configure({ mode: 'serial' })

  let api: APIRequestContext
  let previous: { enabled?: boolean; gptPath?: string } = {}
  const created: Created[] = []
  let childId = ''
  let longPostId = ''

  async function make(collection: string, data: Record<string, unknown>): Promise<string> {
    const res = await api.post(`/api/${collection}`, { data })
    expect(res.ok(), `${collection} create: ${await res.text()}`).toBe(true)
    const id = String(((await res.json()) as { doc: { id: string } }).doc.id)
    created.push({ collection, id })
    return id
  }

  test.beforeAll(async () => {
    test.setTimeout(120_000)
    api = await authedRequest()
    const current = (await (await api.get('/api/globals/ad-settings')).json()) as { enabled?: boolean; gptPath?: string }
    previous = { enabled: Boolean(current.enabled), gptPath: current.gptPath ?? '' }
    const set = await api.post('/api/globals/ad-settings', { data: { enabled: true, gptPath: GPT_PATH } })
    expect(set.ok(), await set.text()).toBe(true)

    // Leftovers of a crashed run.
    for (const slug of [CHILD.slug, PARENT.slug]) {
      const found = (await (await api.get(`/api/categories?where[slug][equals]=${slug}&limit=1`)).json()) as { docs: { id: string }[] }
      for (const doc of found.docs) await api.delete(`/api/categories/${doc.id}`)
    }
    const parentId = await make('categories', PARENT)
    childId = await make('categories', { ...CHILD, parent: parentId })
    longPostId = await make('posts', {
      _status: 'published',
      categories: [childId],
      layout: [textBlock('Long A', 10), textBlock('Long B', 10)],
      slug: LONG_SLUG,
      title: 'E2E ads long post',
    })
    const banner = (await (await api.get('/api/ad-slot-types?where[name][equals]=banner320x50&limit=1')).json()) as { docs: { id: string }[] }
    await make('posts', {
      _status: 'published',
      categories: [childId],
      layout: [textBlock('Short', 5), { blockType: 'adSlot', slotIndex: 'e2e-block', slotType: banner.docs[0].id }],
      slug: SHORT_SLUG,
      title: 'E2E ads short post',
    })
  })

  test.afterAll(async () => {
    test.setTimeout(60_000)
    for (const item of [...created].reverse()) {
      await api.delete(`/api/${item.collection}/${item.id}${item.collection === 'posts' ? '?trash=true' : ''}`).catch(() => undefined)
    }
    await api
      .post('/api/globals/ad-settings', { data: { enabled: previous.enabled ?? false, gptPath: previous.gptPath ?? '' } })
      .catch(() => undefined)
    await api.dispose()
  })

  test.describe('desktop 1440px', () => {
    test.use({ viewport: { height: 900, width: 1440 } })

    test('home: billboard and interstitial, no sidebar, no sticky banner', async ({ page }) => {
      await page.goto('/')
      // 970x250 billboard (1) and interstitial (3). The 320x50 sticky banner (2) has no desktop size.
      await expectDisplayed(page, ids('1', '3'))
      expect(await errorsOf(page)).toEqual([])
      expect(await domIds(page)).toEqual(expect.arrayContaining(ids('1', '2', '3')))
      expect(await domIds(page)).not.toContain('ad-slot-6')
      expect(await domIds(page)).not.toContain('ad-slot-4')

      expect(await lastTargeting(page)).toEqual({ artid: '00000', cat: 'home-home', parent: '', sect: 'home', sub: '', url: '/' })

      const all = await calls(page)
      expect(all.filter((c) => c.fn === 'enableServices')).toHaveLength(1)
      const enable = all.findIndex((c) => c.fn === 'enableServices')
      const firstDisplay = all.findIndex((c) => c.fn === 'display')
      expect(enable).toBeGreaterThan(-1)
      expect(enable).toBeLessThan(firstDisplay)
      const billboard = all.find((c) => c.fn === 'defineSlot' && c.id === 'ad-slot-1')
      expect(billboard?.sizes).toEqual([[970, 250], [320, 150]])
      expect(billboard && (billboard as unknown as { path: string }).path).toBe(`/${GPT_PATH}`)
      // 'immediate' slots carry no loading=lazy; the interstitial does.
      const lazyFor = (id: string) => all.some((c) => c.fn === 'slot.setTargeting' && c.id === id && c.key === 'loading' && c.value === 'lazy')
      expect(lazyFor('ad-slot-1')).toBe(false)
      expect(lazyFor('ad-slot-3')).toBe(true)
      expect(all.some((c) => c.fn === 'enableLazyLoad')).toBe(true)
    })

    test('long post: billboard, interstitial, in-read 1-5, sidebar 6 and 4', async ({ page }) => {
      await page.goto(`/posts/${LONG_SLUG}`)
      await expectDisplayed(page, ids('1', '3', 'inread1', 'inread2', 'inread3', 'inread4', 'inread5', '4', '6'))
      expect(await errorsOf(page)).toEqual([])

      // Two text blocks of ten paragraphs: ads after paragraphs 1, 3, 9, 12 and 15 (positions 1, 3, 9, 12, 15).
      const order = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.entry-content p, article p, .googleAds[data-adtype^="inread"]'))
          .map((el) => (el.matches('.googleAds') ? el.id : (el.textContent ?? '').match(/paragraph (\d+)/)?.[1] ?? ''))
          .filter(Boolean),
      )
      const afterParagraph = (id: string) => {
        const at = order.indexOf(id)
        return at > 0 ? order[at - 1] : null
      }
      expect(order.filter((v) => v.startsWith('ad-slot-inread'))).toEqual(
        ['inread1', 'inread2', 'inread3', 'inread4', 'inread5'].map((n) => `ad-slot-${n}`),
      )
      expect(['1', '2', '3', '4', '5'].map((n) => afterParagraph(`ad-slot-inread${n}`))).toEqual(['1', '3', '9', '2', '5'])

      // Targeting: category chain (parent first), first category slug, post id, path.
      const targeting = await lastTargeting(page)
      expect(targeting).toEqual({
        artid: longPostId,
        cat: CHILD.slug,
        parent: '',
        sect: `${PARENT.slug} ${CHILD.slug}`,
        sub: '',
        url: `/posts/${LONG_SLUG}`,
      })

      // In-read sizes on desktop: 700x400, 1x1 and 300x251 for the first, 300x25n for the rest.
      const displays = (await calls(page)).filter((c) => c.fn === 'display')
      const size = (id: string) => displays.find((c) => c.id === id)?.size
      expect(size('ad-slot-inread1')).toEqual([[700, 400], [1, 1], [300, 251]])
      expect(size('ad-slot-inread2')).toEqual([[300, 252]])
      expect(size('ad-slot-inread5')).toEqual([[300, 255]])
      expect(size('ad-slot-4')).toEqual([[300, 600]])
      expect(size('ad-slot-6')).toEqual([[300, 250]])

      // Sidebar sits in the rail, in placement order (6 then 4).
      const rail = await page.evaluate(() => Array.from(document.querySelectorAll('.ad-rail .googleAds')).map((el) => el.id))
      expect(rail).toEqual(['ad-slot-6', 'ad-slot-4'])
    })

    test('short post: the last-two rule leaves only in-read 1 and 2', async ({ page }) => {
      await page.goto(`/posts/${SHORT_SLUG}`)
      await expectDisplayed(page, ids('1', '3', 'inread1', 'inread2', '4', '6'))
    })

    test('category archive: 1, 3, 6, 4 with category targeting', async ({ page }) => {
      await page.goto(`/category/${CHILD.slug}`)
      await expectDisplayed(page, ids('1', '3', '4', '6'))
      expect(await errorsOf(page)).toEqual([])
      expect(await domIds(page)).not.toContain('ad-slot-inread1')
      expect(await lastTargeting(page)).toEqual({
        artid: childId,
        cat: CHILD.slug,
        parent: '',
        sect: `${PARENT.slug} ${CHILD.slug}`,
        sub: '',
        url: `/category/${CHILD.slug}`,
      })
    })

    test('client-side navigation destroys the old slots and defines the new ones once', async ({ page }) => {
      await page.goto('/')
      await expectDisplayed(page, ids('1', '3'))
      const startCalls = (await calls(page)).length

      // home -> a category archive through the app router (the demo themes use plain anchors, which reload the document).
      const push = (to: string) =>
        page.evaluate((target) => (window as unknown as { next: { router: { push(href: string): void } } }).next.router.push(target), to)
      await page.evaluate(() => ((window as unknown as { __marker?: string }).__marker = 'same-document'))
      const href = `/category/${CHILD.slug}`
      await push(href)
      await expect(page).toHaveURL(new RegExp(`${href}$`))
      const settled = async (expected: string[]) =>
        expect
          .poll(async () => {
            const live = (await liveIds(page)).sort()
            const dom = (await domIds(page)).filter((id) => id !== 'ad-slot-2').sort()
            return JSON.stringify(live) === JSON.stringify(dom) ? live : dom
          })
          .toEqual(expected)
      await settled(ids('1', '3', '4', '6'))

      expect(await page.evaluate(() => (window as unknown as { __marker?: string }).__marker)).toBe('same-document')
      const afterNav = (await calls(page)).slice(startCalls)
      // The first thing after the click is the old route's slots going away (dev's strict mode then mounts the new route twice).
      expect(afterNav.find((c) => c.fn === 'destroySlots')?.ids?.sort()).toEqual(ids('1', '3'))
      expect(new Set(afterNav.filter((c) => c.fn === 'defineSlot').map((c) => c.id as string))).toEqual(new Set(ids('1', '3', '4', '6')))
      // enableServices only once per page life; the targeting was cleared and set again.
      expect(afterNav.some((c) => c.fn === 'enableServices')).toBe(false)
      expect(afterNav.some((c) => c.fn === 'clearTargeting')).toBe(true)
      const targeting = await lastTargeting(page)
      expect(targeting.url).toBe(href)
      expect(targeting.artid).not.toBe('00000')
      expect(await errorsOf(page)).toEqual([])

      // category -> the long post.
      const mark = (await calls(page)).length
      await push(`/posts/${LONG_SLUG}`)
      await expect(page).toHaveURL(new RegExp(`/posts/${LONG_SLUG}$`))
      await settled(ids('1', '3', 'inread1', 'inread2', 'inread3', 'inread4', 'inread5', '4', '6'))
      const second = (await calls(page)).slice(mark)
      expect(second.find((c) => c.fn === 'destroySlots')?.ids?.sort()).toEqual(ids('1', '3', '4', '6'))
      expect((await lastTargeting(page)).url).toBe(`/posts/${LONG_SLUG}`)
      expect((await lastTargeting(page)).artid).toBe(longPostId)
      expect(await page.evaluate(() => (window as unknown as { __marker?: string }).__marker)).toBe('same-document')

      // Over the whole page life no id was ever defined twice without being destroyed first.
      const live = new Set<string>()
      for (const call of await calls(page)) {
        if (call.fn === 'defineSlot') {
          expect(live.has(call.id as string), `duplicate live id ${call.id}`).toBe(false)
          live.add(call.id as string)
        }
        if (call.fn === 'destroySlots') for (const id of call.ids ?? []) live.delete(id)
      }
      expect(await errorsOf(page)).toEqual([])
    })

    test('rendered creatives: interstitial opens over the viewport and Escape closes it', async ({ page }) => {
      await page.addInitScript(() => ((window as unknown as { __gptRender?: boolean }).__gptRender = true))
      await page.goto('/')
      await expectDisplayed(page, ids('1', '3'))
      const interstitial = page.locator('.code-block.ads-role-interstitial')
      await expect(interstitial).toHaveClass(/active/, { timeout: 15_000 })
      const box = await interstitial.boundingBox()
      expect(box).toMatchObject({ height: 900, width: 1440, x: 0, y: 0 })
      await expect(page.locator('.ads-interstitial-header')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(interstitial).not.toHaveClass(/active/)
      // Billboard got its rendered class, and the desktop view has no sticky mobile banner.
      await expect(page.locator('#ad-slot-1')).toHaveClass(/gpt-slot-rendered/)
      await expect(page.locator('.ads-region-sticky-footer')).toBeHidden()
    })
  })

  test.describe('mobile 390px', () => {
    test.use({ viewport: { height: 844, width: 390 } })

    test('home: billboard, sticky banner and interstitial; no sidebar', async ({ page }) => {
      await page.goto('/')
      await expectDisplayed(page, ids('1', '2', '3'))
      expect(await errorsOf(page)).toEqual([])
      const defines = (await calls(page)).filter((c) => c.fn === 'defineSlot')
      // 320x50 exists only on mobile.
      expect(defines.find((c) => c.id === 'ad-slot-2')?.sizes).toEqual([[320, 50]])
      const displays = (await calls(page)).filter((c) => c.fn === 'display')
      expect(displays.find((c) => c.id === 'ad-slot-1')?.size).toEqual([[320, 150]])
      expect(displays.find((c) => c.id === 'ad-slot-3')?.size).toEqual([[320, 480]])
      expect(displays.find((c) => c.id === 'ad-slot-2')?.size).toEqual([[320, 50]])
    })

    test('long post: in-read mobile sizes and the sidebar after the article', async ({ page }) => {
      await page.goto(`/posts/${LONG_SLUG}`)
      await expectDisplayed(page, ids('1', '2', '3', 'inread1', 'inread2', 'inread3', 'inread4', 'inread5', '4', '6'))
      expect(await errorsOf(page)).toEqual([])
      const displays = (await calls(page)).filter((c) => c.fn === 'display')
      const size = (id: string) => displays.find((c) => c.id === id)?.size
      expect(size('ad-slot-inread1')).toEqual([[320, 500], [1, 1], [300, 251]])
      expect(size('ad-slot-inread3')).toEqual([[300, 253]])
      // Below 1200px the rail flows after the article instead of sitting beside it.
      const layout = await page.evaluate(() => {
        const rail = document.querySelector('.ad-rail')?.getBoundingClientRect()
        const article = document.querySelector('article')?.getBoundingClientRect()
        return { articleBottom: article?.bottom ?? 0, railTop: rail?.top ?? 0, scrollX: document.documentElement.scrollWidth - window.innerWidth }
      })
      expect(layout.railTop).toBeGreaterThanOrEqual(layout.articleBottom - 1)
      expect(layout.scrollX).toBeLessThanOrEqual(0)
    })

    test('an adSlot block with the 320x50 type stays in the flow and visible', async ({ page }) => {
      await page.addInitScript(() => ((window as unknown as { __gptRender?: boolean }).__gptRender = true))
      await page.goto(`/posts/${SHORT_SLUG}`)
      await expect(page.locator('#ad-slot-e2e-block iframe')).toBeAttached({ timeout: 30_000 })
      const style = await page.locator('.code-block-e2e-block').evaluate((el) => {
        const css = getComputedStyle(el)
        return { opacity: css.opacity, position: css.position, pointer: css.pointerEvents }
      })
      expect(style).toEqual({ opacity: '1', pointer: 'auto', position: 'static' })
    })

    test('the sticky banner is fixed to the bottom once it holds a creative', async ({ page }) => {
      await page.addInitScript(() => ((window as unknown as { __gptRender?: boolean }).__gptRender = true))
      await page.goto('/')
      await expectDisplayed(page, ids('1', '2', '3'))
      const sticky = page.locator('.ads-region-sticky-footer')
      await expect(sticky).toHaveCSS('opacity', '1')
      // The creative inside the region is visible and clickable, not a second fixed, transparent layer.
      await expect(page.locator('#ad-slot-2 iframe')).toBeVisible()
      await expect(page.locator('.ads-region-sticky-footer .code-block')).toHaveCSS('opacity', '1')
      await expect(page.locator('.ads-region-sticky-footer .code-block')).toHaveCSS('position', 'static')
      await page.keyboard.press('Escape') // close the interstitial first
      const box = await sticky.boundingBox()
      expect(box).not.toBeNull()
      expect(Math.round(box!.y + box!.height)).toBe(844)
    })
  })

  test('ads off: no gpt.js, no slot markup', async ({ page, request }) => {
    const off = await api.post('/api/globals/ad-settings', { data: { enabled: false } })
    expect(off.ok()).toBe(true)
    try {
      const html = await (await request.get('/')).text()
      expect(html).not.toContain('securepubads')
      expect(html).not.toContain('googleAds')
      await page.goto(`/posts/${LONG_SLUG}`)
      expect(await page.locator('.googleAds').count()).toBe(0)
      expect(await page.evaluate(() => Boolean((window as unknown as { __gptCalls?: unknown }).__gptCalls))).toBe(false)
    } finally {
      const on = await api.post('/api/globals/ad-settings', { data: { enabled: true, gptPath: GPT_PATH } })
      expect(on.ok()).toBe(true)
    }
  })
})

// ---------------------------------------------------------------------------------------------
// Custom ads (own images and videos). Same stubbed-GPT page fixture; analytics is intercepted in the
// browser (the collector drops headless browsers as bots, so the server never sees these events).
// ---------------------------------------------------------------------------------------------

// 64x64, 1 s, VP8 WebM (about 800 bytes), generated with ffmpeg.
const WEBM = Buffer.from(
  'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAALuEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEyTbuMU6uEHFO7a1OsggLY7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjMuMS4xMDFXQYxMYXZmNjMuMS4xMDFEiYhAj0AAAAAAABZUrmvXrgEAAAAAAABO14EBc8WIeUWPV0ZRqS+cgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QF9eEA4JCwgUC6gUCagQJVsIRVuYEBVe6BAOwBAAAAAAAAAgAAElTDZ/pzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYzLjEuMTAxc3PVY8CLY8WIeUWPV0ZRqS9nyKBFo4dFTkNPREVSRIeTTGF2YzYzLjEuMTAxIGxpYnZweGfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDEuMDAwMDAwMDAwAB9DtnVBIeeBAKPEgQAAgNADAJ0BKkAAQAAARwiFhYiFhIgCAgJ1qgP4A/oCBxpGRgFwx0hLxAD+/W7z/+OZNzDE/45t//FhPA4oyP/xUQCjloEAZADRAQABEBAAGAAYWC/0AAiOgACjloEAyADRAQABEBAAGAAYWC/0AAiOgACjloEBLADRAQABEBAAGAAYWC/0AAiOgACjloEBkADRAQABEBAAGAAYWC/0AAiOgACjloEB9ADRAQABEBAAGAAYWC/0AAiOgACjloECWADRAQABEBAAGAAYWC/0AAiOgACjloECvADRAQABEBAUYABhYL/QACI6AACjloEDIADRAQABEBAAGAAYWC/0AAiOgACjloEDhADRAQABEBAAGAAYWC/0AAiOgAAcU7trkbuPs4EAt4r3gQHxggGx8IED',
  'base64',
)

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buffer: Buffer): number {
  let c = 0xffffffff
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}
/** A solid-colour PNG of the given size. */
function solidPng(width: number, height: number, [r, g, b]: [number, number, number]): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3)])
  for (let x = 0; x < width; x++) {
    row[1 + x * 3] = r
    row[2 + x * 3] = g
    row[3 + x * 3] = b
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

type AdEvent = {
  creativeId?: string
  mediaType?: string
  name?: string
  placementKey?: string
  region?: string
  slotType?: string
}

const CUSTOM_PAGE = 'e2e-custom-page'
const OVERRIDE_OFF_POST = 'e2e-ads-override-off'
const OVERRIDE_TOP_POST = 'e2e-ads-override-top'
const CUSTOM_POST = 'e2e-custom-post'
const LANDING = (name: string) => `https://advertiser.example/${name}`

test.describe('Custom ads (stubbed GPT)', () => {
  test.describe.configure({ mode: 'serial' })

  let api: APIRequestContext
  let previousSettings: Record<string, unknown> = {}
  const created: Created[] = []
  const placementIds: Record<string, string> = {}
  const creativeIds: Record<string, string> = {}
  const mediaUrls: Record<string, string> = {}

  async function make(collection: string, data: Record<string, unknown>): Promise<{ doc: Record<string, unknown>; id: string }> {
    const res = await api.post(`/api/${collection}`, { data })
    expect(res.ok(), `${collection} create: ${await res.text()}`).toBe(true)
    const doc = ((await res.json()) as { doc: Record<string, unknown> }).doc
    const id = String(doc.id)
    created.push({ collection, id })
    return { doc, id }
  }

  async function upload(name: string, file: Buffer, mimeType: string): Promise<{ id: string; url: string }> {
    const res = await api.post('/api/media', {
      multipart: { _payload: JSON.stringify({ alt: `E2E custom ${name}` }), file: { buffer: file, mimeType, name } },
    })
    expect(res.ok(), `media upload ${name}: ${await res.text()}`).toBe(true)
    const doc = ((await res.json()) as { doc: { id: string; url: string } }).doc
    created.push({ collection: 'media', id: String(doc.id) })
    return { id: String(doc.id), url: doc.url }
  }

  /** Records and swallows every collector request, so no event reaches the server. */
  async function captureEvents(page: Page): Promise<AdEvent[]> {
    const events: AdEvent[] = []
    // Playwright does not reliably intercept navigator.sendBeacon (the tracker beacons ad_click), and
    // Chromium hides Blob bodies from route interception. Resend beacons through fetch with a text body,
    // so the route below sees every batch; the app itself still calls sendBeacon.
    await page.addInitScript(() => {
      navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) => {
        const send = (body: string) => void fetch(url, { body, keepalive: true, method: 'POST' }).catch(() => undefined)
        if (data instanceof Blob) void data.text().then(send)
        else send(typeof data === 'string' ? data : '')
        return true
      }
    })
    await page.route('**/next/events', async (route) => {
      try {
        const body = JSON.parse(route.request().postData() ?? '{}') as { events?: AdEvent[] }
        events.push(...(body.events ?? []))
      } catch {
        // not JSON: ignore
      }
      await route.fulfill({ status: 204 })
    })
    return events
  }
  const named = (events: AdEvent[], name: string, creativeId: string) =>
    events.filter((event) => event.name === name && event.creativeId === creativeId)

  /** Makes `Math.random()` return a constant, so the weighted pick is known. */
  // Not an exact constant: React builds its internal property keys from Math.random(), and identical keys
  // let one React DOM copy on the page skip attaching its event listeners. A tiny growing offset keeps the
  // keys unique while every value stays (well within weight boundaries) at the seed.
  const seedRandom = (page: Page, value: number) =>
    page.addInitScript((v) => {
      let n = 0
      Math.random = () => v + (n++ % 100_000) * 1e-9
    }, value)

  test.beforeAll(async () => {
    test.setTimeout(180_000)
    api = await authedRequest()
    const current = (await (await api.get('/api/globals/ad-settings?depth=0')).json()) as Record<string, unknown>
    previousSettings = { enabled: Boolean(current.enabled), gptPath: current.gptPath ?? '', inread: current.inread, interstitial: current.interstitial }

    // Leftovers of a crashed run.
    for (const [collection, field] of [['ad-placements', 'title'], ['ad-creatives', 'name']] as const) {
      const found = (await (await api.get(`/api/${collection}?where[${field}][like]=E2E custom&limit=100&depth=0`)).json()) as { docs: { id: string }[] }
      for (const doc of found.docs) await api.delete(`/api/${collection}/${doc.id}`)
    }
    const oldMedia = (await (await api.get('/api/media?where[alt][like]=E2E custom&limit=100&depth=0')).json()) as { docs: { id: string }[] }
    for (const doc of oldMedia.docs) await api.delete(`/api/media/${doc.id}`)

    const types = (await (await api.get('/api/ad-slot-types?limit=0&depth=0')).json()) as { docs: { id: string; name: string }[] }
    const type = (name: string) => types.docs.find((doc) => doc.name === name)!.id
    const fits = [type('banner300x250'), type('banner320x50'), type('banner750x450'), type('inread1'), type('banner970x250')]

    const image = await upload('image.png', solidPng(300, 250, [30, 90, 200]), 'image/png')
    const poster = await upload('poster.png', solidPng(300, 250, [200, 90, 30]), 'image/png')
    const video = await upload('video.webm', WEBM, 'video/webm')
    mediaUrls.image = image.url

    const creative = async (key: string, extra: Record<string, unknown>) => {
      creativeIds[key] = (
        await make('ad-creatives', {
          clickUrl: LANDING(key),
          media: image.id,
          name: `E2E custom ${key}`,
          slotTypes: fits,
          ...extra,
        })
      ).id
    }
    await creative('image', { altText: 'E2E image ad', weight: 1 })
    await creative('video', { altText: 'E2E video ad', media: video.id, poster: poster.id, weight: 3 })
    await creative('ended', { endAt: '2020-01-01T00:00:00.000Z', weight: 100 })
    await creative('future', { startAt: '2099-01-01T00:00:00.000Z', weight: 100 })
    await creative('same-tab', { openInNewTab: false })

    const placement = async (key: string, data: Record<string, unknown>) => {
      placementIds[key] = (
        await make('ad-placements', {
          creatives: [],
          devices: 'all',
          pageTypes: ['post'],
          slotIndex: `e2e-${key}`,
          source: 'custom',
          title: `E2E custom ${key}`,
          ...data,
        })
      ).id
    }
    await placement('top', { creatives: [creativeIds.image], region: 'top', slotType: type('banner300x250') })
    await placement('side', {
      creatives: [creativeIds.image, creativeIds.video, creativeIds.ended, creativeIds.future],
      region: 'sidebar',
      slotType: type('banner300x250'),
    })
    // The seeded Google interstitial skips page type "page", so this one is the only overlay there.
    await placement('inter', { creatives: [creativeIds.image], pageTypes: ['page'], region: 'interstitial', slotType: type('banner750x450') })
    await placement('sticky', { creatives: [creativeIds['same-tab']], devices: 'mobile', pageTypes: ['page'], region: 'sticky-footer', slotType: type('banner320x50') })

    const set = await api.post('/api/globals/ad-settings', {
      data: {
        enabled: true,
        gptPath: GPT_PATH,
        inread: { ...((current.inread as object) ?? {}), creatives: [creativeIds.image], source: 'custom' },
        interstitial: { ...((current.interstitial as object) ?? {}), autoCloseSeconds: 60, skipSeconds: 1 },
      },
    })
    expect(set.ok(), await set.text()).toBe(true)

    await make('posts', { _status: 'published', layout: [textBlock('Custom A', 10), textBlock('Custom B', 10)], slug: CUSTOM_POST, title: 'E2E custom ads post' })
    await make('pages', { _status: 'published', layout: [textBlock('Custom page', 4)], slug: CUSTOM_PAGE, title: 'E2E custom ads page' })
    // Per-post ad settings: "No ads", and a custom billboard.
    await make('posts', {
      _status: 'published',
      adOverrides: { mode: 'off' },
      layout: [textBlock('Override off A', 10), textBlock('Override off B', 10)],
      slug: OVERRIDE_OFF_POST,
      title: 'E2E ads override: no ads',
    })
    await make('posts', {
      _status: 'published',
      adOverrides: { top: { creatives: [creativeIds.image], mode: 'custom' } },
      layout: [textBlock('Override top A', 10), textBlock('Override top B', 10)],
      slug: OVERRIDE_TOP_POST,
      title: 'E2E ads override: custom billboard',
    })
  })

  test.afterAll(async () => {
    test.setTimeout(90_000)
    for (const item of [...created].reverse()) {
      const query = item.collection === 'posts' || item.collection === 'pages' ? '?trash=true' : ''
      await api.delete(`/api/${item.collection}/${item.id}${query}`).catch(() => undefined)
    }
    await api.post('/api/globals/ad-settings', { data: previousSettings }).catch(() => undefined)
    await api.dispose()
  })

  test.describe('desktop 1440px', () => {
    test.use({ viewport: { height: 900, width: 1440 } })

    test('renders the image in the top slot with the link attributes', async ({ page }) => {
      await seedRandom(page, 0.1)
      await page.goto(`/posts/${CUSTOM_POST}`)
      const top = page.locator('#ad-slot-e2e-top')
      await expect(top).toHaveAttribute('data-state', 'ready')
      await expect(top.locator('.customAd-label')).toHaveText('Advertisement')
      const link = top.locator('a.customAd-link')
      await expect(link).toHaveAttribute('href', LANDING('image'))
      await expect(link).toHaveAttribute('rel', 'sponsored noopener')
      await expect(link).toHaveAttribute('target', '_blank')
      const img = link.locator('img')
      await expect(img).toBeVisible()
      await expect(img).toHaveAttribute('alt', 'E2E image ad')
      expect(await img.getAttribute('src')).toContain(mediaUrls.image.split('/').pop()!.replace(/\.png$/, ''))
      expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0)
      // Custom positions are never Google slots.
      expect(await page.locator('#ad-slot-e2e-top.googleAds').count()).toBe(0)
    })

    test('a post set to "No ads" has no ad markup and defines no slots', async ({ page }) => {
      await page.goto(`/posts/${OVERRIDE_OFF_POST}`)
      await expect(page.locator('article, main').first()).toBeVisible()
      await expect(page.locator('.googleAds, .customAd, .ads-region, .ad-rail')).toHaveCount(0)
      // Give the (absent) ads script time to act, then check nothing was defined or displayed.
      await page.waitForTimeout(1500)
      const made = (await calls(page)).filter((call) => call.fn === 'defineSlot' || call.fn === 'display')
      expect(made).toEqual([])
      expect(await errorsOf(page)).toEqual([])
    })

    test('a custom billboard override shows the chosen ad and reports it under the placement', async ({ page }) => {
      const events = await captureEvents(page)
      await seedRandom(page, 0.1)
      await page.goto(`/posts/${OVERRIDE_TOP_POST}`)
      const top = page.locator('#ad-slot-e2e-top')
      await expect(top).toHaveAttribute('data-state', 'ready')
      await expect(top.locator('a.customAd-link img')).toBeVisible()
      await expect(top.locator('a.customAd-link')).toHaveAttribute('href', LANDING('image'))
      // The seeded Google billboard is replaced too: only the chosen ads are shown in this position.
      expect(await page.locator('#ad-slot-1.googleAds').count()).toBe(0)
      await expect
        .poll(() => events.some((event) => event.name === 'page_viewed'), {
          message: 'No analytics events: run the app with ANALYTICS_PROVIDER=demo (or another provider)',
          timeout: 15_000,
        })
        .toBe(true)
      // The override applies to every top placement that fits the ad (the seeded billboard too), and their
      // impressions arrive in no fixed order: look for this placement's own one.
      await expect
        .poll(
          () =>
            named(events, 'ad_impression', creativeIds.image).filter(
              (event) => event.region === 'top' && event.placementKey === placementIds.top,
            ).length,
          { timeout: 20_000 },
        )
        .toBeGreaterThanOrEqual(1)
    })

    test('in-article slots show the custom creative', async ({ page }) => {
      await seedRandom(page, 0.1)
      await page.goto(`/posts/${CUSTOM_POST}`)
      const inread = page.locator('.ps-rl > .customAd')
      await expect(inread.first()).toHaveAttribute('data-state', 'ready')
      expect(await inread.count()).toBeGreaterThan(0)
      await expect(inread.first().locator('a')).toHaveAttribute('href', LANDING('image'))
    })

    test('the weighted pick follows Math.random; ended and not yet started ads never show', async ({ page }) => {
      // Live pool in the sidebar: image (weight 1) and video (weight 3); ended and future weigh 100 each but are not live.
      const expectations: Array<[number, string]> = [[0, 'image'], [0.2, 'image'], [0.26, 'video'], [0.5, 'video'], [0.999, 'video']]
      for (const [value, expected] of expectations) {
        const fresh = await page.context().newPage()
        await seedRandom(fresh, value)
        await fresh.goto(`/posts/${CUSTOM_POST}`)
        const side = fresh.locator('#ad-slot-e2e-side')
        await expect(side).toHaveAttribute('data-state', 'ready')
        await expect(side.locator('a.customAd-link')).toHaveAttribute('href', LANDING(expected))
        const hrefs = await fresh.locator('.customAd a').evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href))
        expect(hrefs.some((href) => href.endsWith('/ended') || href.endsWith('/future'))).toBe(false)
        await fresh.close()
      }
    })

    test('the video renders with a poster and plays muted', async ({ page }) => {
      await seedRandom(page, 0.9)
      await page.goto(`/posts/${CUSTOM_POST}`)
      const side = page.locator('#ad-slot-e2e-side')
      await expect(side).toHaveAttribute('data-state', 'ready')
      const video = side.locator('video')
      await expect(video).toHaveAttribute('poster', /.+/)
      await expect(video).toHaveJSProperty('muted', true)
      await expect(video).toHaveAttribute('loop', '')
      await expect(video.locator('source')).toHaveAttribute('type', 'video/webm')
      await side.scrollIntoViewIfNeeded()
      await expect.poll(() => video.evaluate((el: HTMLVideoElement) => !el.paused), { timeout: 15_000 }).toBe(true)
    })

    test('sends ad_impression, ad_video_start and ad_click with the right fields', async ({ page }) => {
      const events = await captureEvents(page)
      await seedRandom(page, 0.9)
      await page.goto(`/posts/${CUSTOM_POST}`)
      const side = page.locator('#ad-slot-e2e-side')
      await expect(side.locator('video')).toBeVisible()
      await side.scrollIntoViewIfNeeded()
      // The sidebar rail may be taller than the viewport: put the video in the middle of the screen.
      await side.evaluate((el) => el.scrollIntoView({ block: 'center' }))

      // The tracker only runs when the app has an analytics provider (CI sets ANALYTICS_PROVIDER=demo).
      await expect
        .poll(() => events.some((event) => event.name === 'page_viewed'), {
          message: 'No analytics events: run the app with ANALYTICS_PROVIDER=demo (or another provider)',
          timeout: 15_000,
        })
        .toBe(true)
      await expect.poll(() => named(events, 'ad_impression', creativeIds.video).length, { timeout: 20_000 }).toBe(1)
      await expect.poll(() => named(events, 'ad_video_start', creativeIds.video).length, { timeout: 20_000 }).toBe(1)
      expect(named(events, 'ad_impression', creativeIds.video)[0]).toMatchObject({
        mediaType: 'video',
        placementKey: placementIds.side,
        region: 'sidebar',
        slotType: 'banner300x250',
      })
      expect(named(events, 'ad_video_start', creativeIds.video)[0]).toMatchObject({ mediaType: 'video', region: 'sidebar' })
      // The image in the top slot is also counted, once.
      await expect.poll(() => named(events, 'ad_impression', creativeIds.image).length, { timeout: 20_000 }).toBeGreaterThanOrEqual(1)

      const popup = page.waitForEvent('popup').catch(() => null)
      // The 64x64 test video is small enough for the corner unmute button to cover its centre: click the top-left.
      await side.locator('a.customAd-link').click({ position: { x: 4, y: 4 } })
      await expect.poll(() => named(events, 'ad_click', creativeIds.video).length, { timeout: 10_000 }).toBe(1)
      expect(named(events, 'ad_click', creativeIds.video)[0]).toMatchObject({
        mediaType: 'video',
        placementKey: placementIds.side,
        region: 'sidebar',
        slotType: 'banner300x250',
      })
      await (await popup)?.close()
      // Only one impression and one video start per page view, however long it plays.
      expect(named(events, 'ad_impression', creativeIds.video)).toHaveLength(1)
      expect(named(events, 'ad_video_start', creativeIds.video)).toHaveLength(1)
    })

    test('a custom interstitial takes focus, traps Tab, and Escape closes it and gives focus back', async ({ page }) => {
      const events = await captureEvents(page)
      await seedRandom(page, 0.1)
      await page.goto(`/${CUSTOM_PAGE}`)
      const overlay = page.locator('.code-block.ads-role-interstitial.ads-source-custom')
      await expect(overlay).toHaveClass(/active/, { timeout: 15_000 })
      await expect(overlay).toHaveAttribute('role', 'dialog')
      expect(await overlay.boundingBox()).toMatchObject({ height: 900, width: 1440, x: 0, y: 0 })
      await expect(overlay.locator('img')).toBeVisible()
      await expect.poll(() => named(events, 'ad_impression', creativeIds.image).filter((e) => e.region === 'interstitial').length).toBe(1)

      // Focus is in the dialog (the dialog itself, then the Continue control once the 1 s countdown ends).
      const continueButton = overlay.locator('.ads-interstitial-continue')
      await expect(continueButton).toBeVisible({ timeout: 10_000 })
      await expect(continueButton).toBeFocused()
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('Tab')
        expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.ads-role-interstitial')))).toBe(true)
      }
      await page.keyboard.press('Shift+Tab')
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.ads-role-interstitial')))).toBe(true)

      await page.keyboard.press('Escape')
      await expect(overlay).not.toHaveClass(/active/)
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.ads-role-interstitial')))).toBe(false)
    })

    test('a custom interstitial closes with the Continue button', async ({ page }) => {
      await page.goto(`/${CUSTOM_PAGE}`)
      const overlay = page.locator('.code-block.ads-role-interstitial.ads-source-custom')
      await expect(overlay).toHaveClass(/active/, { timeout: 15_000 })
      await overlay.locator('.ads-interstitial-continue').click({ timeout: 10_000 })
      await expect(overlay).not.toHaveClass(/active/)
    })
  })

  test.describe('mobile 390px', () => {
    test.use({ viewport: { height: 844, width: 390 } })

    test('the sticky footer shows a custom ad and sticks to the bottom', async ({ page }) => {
      await page.goto(`/${CUSTOM_PAGE}`)
      // Close the interstitial first, it covers the page.
      const overlay = page.locator('.code-block.ads-role-interstitial.ads-source-custom')
      await expect(overlay).toHaveClass(/active/, { timeout: 15_000 })
      await page.keyboard.press('Escape')
      await expect(overlay).not.toHaveClass(/active/)

      const sticky = page.locator('.ads-region-sticky-footer')
      const link = sticky.locator('.customAd a.customAd-link')
      await expect(link).toBeVisible({ timeout: 10_000 })
      await expect(link).toHaveAttribute('href', LANDING('same-tab'))
      expect(await link.getAttribute('target')).toBeNull()
      await expect(sticky).toHaveCSS('opacity', '1')
      const box = await sticky.boundingBox()
      expect(box).not.toBeNull()
      expect(Math.round(box!.y + box!.height)).toBeLessThanOrEqual(844)
      expect(Math.round(box!.y + box!.height)).toBeGreaterThan(800)
    })

    test('uses the mobile layout for custom slots on a post', async ({ page }) => {
      await page.goto(`/posts/${CUSTOM_POST}`)
      const top = page.locator('#ad-slot-e2e-top')
      await expect(top).toHaveAttribute('data-state', 'ready')
      const box = await top.boundingBox()
      expect(box!.width).toBeLessThanOrEqual(390)
    })
  })
})

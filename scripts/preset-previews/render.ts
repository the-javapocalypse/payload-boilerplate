import path from 'node:path'
import { pathToFileURL } from 'node:url'

import type { PresetBlock } from '../../src/presetCatalog'

/**
 * Pure HTML builder for the preset preview thumbnails (1200x800). Every preset is drawn as a
 * stack of block "slices" that use the real words from its blocks. Look: deep black / warm ivory,
 * champagne gold hairlines, a high-contrast serif for display type, a light sans for the rest.
 */

export type Tone = 'dark' | 'ivory'
export type Palette = 'sand' | 'sea' | 'dusk' | 'stone' | 'night'

export type SliceLook = {
  /** A file name in public/presets/photos, or null for a tonal gradient placeholder. */
  photo?: string | null
  palette?: Palette
  tone?: Tone
}

export const WIDTH = 1200
export const HEIGHT = 800
export const PHOTO_DIR = path.resolve('public/presets/photos')

const GRADIENTS: Record<Palette, [string, string, string]> = {
  sand: ['#e4d3b4', '#b39a70', '#6e5a3c'],
  sea: ['#b9cfc9', '#5f8a88', '#1f3d40'],
  dusk: ['#dcb9a3', '#a0705f', '#2f2128'],
  stone: ['#dad4c8', '#a39c8c', '#4b4739'],
  night: ['#6d6455', '#2f2b24', '#0b0a08'],
}

const esc = (value: string | null | undefined) =>
  (value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Heights (px) per slice for a preset with these block types, summing to HEIGHT. */
export function sliceHeights(types: string[]): number[] {
  const weight: Record<string, number> = {
    callToAction: 1,
    callout: 1,
    coverBanner: 1.3,
    gallery: 1,
    intro: 1.3,
    pullQuote: 1,
    twoColumns: 1,
  }
  const w = types.map((type) => weight[type] ?? 1)
  const total = w.reduce((a, b) => a + b, 0)
  const heights = w.map((x) => Math.round((x / total) * HEIGHT))
  heights[heights.length - 1] += HEIGHT - heights.reduce((a, b) => a + b, 0)
  return heights
}

function media(look: SliceLook, extra = ''): string {
  const [a, b, c] = GRADIENTS[look.palette ?? 'sand']
  if (look.photo) {
    const url = pathToFileURL(path.join(PHOTO_DIR, look.photo)).href
    return `<div class="media ${extra}" style="background-image:url('${url}')"></div>`
  }
  return `<div class="media grad ${extra}" style="background:
    radial-gradient(120% 90% at 78% 12%, ${a} 0%, transparent 58%),
    radial-gradient(90% 80% at 12% 100%, ${c} 0%, transparent 62%),
    linear-gradient(160deg, ${a}, ${b} 55%, ${c})"></div>`
}

const button = (text?: string | null) => (text ? `<span class="btn">${esc(text)}</span>` : '')
const rule = '<span class="rule"></span>'

type Block<T extends PresetBlock['blockType']> = Extract<PresetBlock, { blockType: T }>

function cover(block: Block<'coverBanner'>, look: SliceLook): string {
  return `${media(look, 'fill')}<div class="shade"></div>
  <div class="cover-copy">${rule}<h2 class="display">${esc(block.heading)}</h2>${button(block.buttonText)}</div>`
}

function intro(block: Block<'intro'>, look: SliceLook): string {
  return `<div class="intro-copy">${rule}<h2 class="display">${esc(block.heading)}</h2>
    <p class="body">${esc(block.standfirst)}</p></div>
  <div class="intro-media"><div class="offset"></div>${media(look)}</div>`
}

function gallery(block: Block<'gallery'>, look: SliceLook, looks: SliceLook[]): string {
  const images = block.images ?? []
  const frames = images
    .map((item, i) => {
      const l = looks[i + 1] ?? { palette: (['sand', 'sea', 'dusk', 'stone'] as Palette[])[i % 4] }
      return `<figure>${media({ palette: l.palette, photo: l.photo })}<figcaption>${esc(item.caption)}</figcaption></figure>`
    })
    .join('')
  return `<div class="gallery-head"><div>${rule}<h2 class="display">${esc(block.heading)}</h2></div>
    <div class="gallery-side"><p class="body">${esc(block.paragraph)}</p>${button(block.buttonText)}</div></div>
  <div class="frames n${images.length}">${frames}</div>`
}

function cta(block: Block<'callToAction'>): string {
  return `<div class="cta-copy"><span class="ornament">&#9670;</span><h2 class="display">${esc(block.heading)}</h2>
    <p class="body">${esc(block.paragraph)}</p>${button(block.buttonText)}</div>`
}

function quote(block: Block<'pullQuote'>): string {
  return `<div class="quote-copy"><span class="mark">&ldquo;</span><p class="display italic">${esc(block.quote)}</p>
    <div class="attr">${rule}<span>${esc(block.attribution)}</span></div></div>`
}

function columns(block: Block<'twoColumns'>): string {
  return `<div class="cols"><div class="col"><span class="num">I</span><p class="body">${esc(block.left)}</p></div>
    <span class="vrule"></span><div class="col"><span class="num">II</span><p class="body">${esc(block.right)}</p></div></div>`
}

function callout(block: Block<'callout'>): string {
  const match = /^(\d+)\s+(.*)$/.exec(block.title ?? '')
  const [, num, title] = match ?? [null, null, block.title]
  return `<div class="callout-row">${num ? `<span class="bignum">${esc(num)}</span>` : rule}
    <h2 class="display">${esc(title)}</h2><p class="body">${esc(block.text)}</p></div>`
}

export function renderSlice(block: PresetBlock, height: number, look: SliceLook, looks: SliceLook[] = []): string {
  const tone = block.blockType === 'coverBanner' ? 'dark' : (look.tone ?? 'ivory')
  const s = Math.min(1, Math.max(0.84, height / 640))
  const inner = (() => {
    switch (block.blockType) {
      case 'coverBanner': return cover(block, look)
      case 'intro': return intro(block, look)
      case 'gallery': return gallery(block, look, looks)
      case 'callToAction': return cta(block)
      case 'pullQuote': return quote(block)
      case 'twoColumns': return columns(block)
      case 'callout': return callout(block)
      default: return ''
    }
  })()
  return `<section class="slice ${tone} t-${block.blockType}${height < HEIGHT ? ' multi' : ''}" style="height:${height}px;--s:${s.toFixed(3)}">${inner}</section>`
}

export function renderPreview(blocks: PresetBlock[], looks: SliceLook[]): string {
  const heights = sliceHeights(blocks.map((block) => block.blockType))
  const slices = blocks.map((block, i) => renderSlice(block, heights[i], looks[i] ?? {}, looks.slice(i)))
  // The gallery receives its own photo list through `looks` (first entry = the gallery slice itself).
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head>
<body><main>${slices.join('')}<div class="frame"></div></main></body></html>`
}

const CSS = `
:root{--gold:#b8955a;--goldl:#d4b77f;--ivory:#f5f0e6;--ink:#15130f;--black:#0c0b09}
*{box-sizing:border-box;margin:0;padding:0}
body{width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;background:#0c0b09;
  font-family:'Avenir Next','Helvetica Neue',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
main{position:relative;width:${WIDTH}px;height:${HEIGHT}px}
.frame{position:absolute;inset:18px;border:1px solid rgba(212,183,127,.55);pointer-events:none}
.slice{position:relative;overflow:hidden;display:flex;align-items:center;padding:0 calc(110px*var(--s)) 0 calc(120px*var(--s))}
.dark{background:radial-gradient(120% 100% at 80% 0%,#1d1a15 0%,var(--black) 60%);color:#f1ebe0}
.ivory{background:radial-gradient(110% 120% at 20% 0%,#fbf8f1 0%,var(--ivory) 55%,#ebe3d3 100%);color:var(--ink)}
.display{font-family:'Didot','Bodoni 72','Playfair Display',Georgia,serif;font-weight:400;
  font-size:calc(78px*var(--s));line-height:1.04;letter-spacing:-.012em}
.display.italic{font-style:italic}
.body{font-weight:300;font-size:calc(26px*var(--s));line-height:1.55;letter-spacing:.01em;opacity:.8}
.dark .body{opacity:.88}
.rule{display:block;width:calc(64px*var(--s));height:1px;background:var(--gold);margin-bottom:calc(30px*var(--s))}
.btn{display:inline-block;margin-top:calc(40px*var(--s));padding:calc(17px*var(--s)) calc(36px*var(--s));
  border:1px solid var(--gold);font-size:calc(17px*var(--s));letter-spacing:.3em;text-transform:uppercase;font-weight:400}
.dark .btn{color:var(--goldl);border-color:var(--goldl)}
.media{position:absolute;inset:0;background-size:cover;background-position:center}
.media::after{content:'';position:absolute;inset:0;
  background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(0,0,0,.14))}
.fill{inset:0}
.shade{position:absolute;inset:0;background:linear-gradient(95deg,rgba(8,7,6,.82) 0%,rgba(8,7,6,.45) 48%,rgba(8,7,6,.12) 100%),
  linear-gradient(0deg,rgba(8,7,6,.55),transparent 55%)}
.t-coverBanner{align-items:flex-end;padding-bottom:calc(92px*var(--s))}
.cover-copy{position:relative;max-width:calc(820px*var(--s) + 100px)}
.cover-copy .display{font-size:calc(104px*var(--s));color:#f6f0e4}
.t-coverBanner.multi .cover-copy .display{font-size:calc(80px*var(--s))}
.t-coverBanner.multi{padding-bottom:calc(64px*var(--s))}
.t-intro{gap:calc(90px*var(--s));justify-content:space-between}
.intro-copy{flex:1 1 52%}.intro-copy .body{margin-top:calc(32px*var(--s));max-width:calc(620px*var(--s) + 120px)}
.intro-media{position:relative;flex:0 0 31%;height:calc(100% - 140px*var(--s))}
.intro-media .media{inset:0}
.offset{position:absolute;inset:calc(-18px*var(--s)) calc(18px*var(--s)) calc(18px*var(--s)) calc(-18px*var(--s));border:1px solid var(--gold)}
.t-gallery{flex-direction:column;align-items:stretch;justify-content:flex-start;gap:calc(40px*var(--s));padding-top:calc(64px*var(--s));padding-bottom:calc(64px*var(--s))}
.gallery-head{display:flex;justify-content:space-between;align-items:flex-end;gap:60px}
.gallery-head .display{font-size:calc(64px*var(--s))}
.gallery-head .rule{margin-bottom:calc(24px*var(--s))}
.gallery-side{max-width:40%;flex:none}.gallery-side .btn{white-space:nowrap}.gallery-head>div:first-child{flex:1}.gallery-side .body{font-size:calc(22px*var(--s))}
.gallery-side .btn{margin-top:calc(22px*var(--s));padding:calc(12px*var(--s)) calc(26px*var(--s))}
.frames{display:grid;gap:calc(26px*var(--s));flex:1;min-height:0}
.frames.n2{grid-template-columns:1fr 1fr}.frames.n3{grid-template-columns:1fr 1fr 1fr}.frames.n4{grid-template-columns:repeat(4,1fr)}
.frames figure{position:relative;display:flex;flex-direction:column;min-height:0}
.frames figure .media{position:relative;inset:auto;flex:1}
.frames figcaption{margin-top:calc(14px*var(--s));font-family:'Didot','Bodoni 72',Georgia,serif;font-style:italic;font-size:calc(24px*var(--s));opacity:.85}
.t-callToAction{justify-content:center;text-align:center;padding:0 calc(160px*var(--s))}
.cta-copy{display:flex;flex-direction:column;align-items:center;max-width:calc(900px*var(--s) + 220px)}
.ornament{color:var(--gold);font-size:calc(20px*var(--s));margin-bottom:calc(32px*var(--s))}
.cta-copy .display{font-size:calc(86px*var(--s))}
.cta-copy .body{margin-top:calc(28px*var(--s));max-width:calc(760px*var(--s) + 60px)}
.cta-copy .btn{background:var(--gold);color:#14110c;border-color:var(--gold)}
.dark .cta-copy .btn{color:#14110c}
.t-pullQuote{justify-content:center}
.quote-copy{max-width:calc(900px*var(--s) + 200px);position:relative}
.mark{display:block;font-family:'Didot',Georgia,serif;font-size:calc(180px*var(--s));line-height:.7;color:var(--gold);margin-bottom:calc(20px*var(--s))}
.quote-copy .display{font-size:calc(66px*var(--s));line-height:1.14}
.attr{display:flex;align-items:center;gap:20px;margin-top:calc(44px*var(--s));font-size:calc(17px*var(--s));letter-spacing:.3em;text-transform:uppercase}
.attr .rule{margin:0;width:calc(56px*var(--s))}
.t-twoColumns{justify-content:center}
.cols{display:flex;gap:calc(70px*var(--s));width:100%;align-items:stretch}
.col{flex:1}.vrule{width:1px;background:var(--gold);opacity:.7}
.num{display:block;font-family:'Didot',Georgia,serif;font-style:italic;color:var(--gold);font-size:calc(40px*var(--s));margin-bottom:calc(18px*var(--s))}
.t-twoColumns .body{font-size:calc(27px*var(--s));opacity:.88}
.t-callout{border-top:1px solid rgba(184,149,90,.5)}
.t-callout:first-of-type{border-top:0}
.callout-row{display:grid;grid-template-columns:calc(140px*var(--s)) 1fr 1.35fr;gap:calc(36px*var(--s));align-items:center;width:100%}
.callout-row .rule{margin:0}
.callout-row .display{font-size:calc(54px*var(--s));line-height:1.08}
.callout-row .body{font-size:calc(27px*var(--s));line-height:1.45}
.bignum{font-family:'Didot',Georgia,serif;font-style:italic;font-size:calc(76px*var(--s));color:var(--gold)}
.t-callout:not(.multi) .display{font-size:calc(100px*var(--s));margin-bottom:calc(36px*var(--s))}
.t-callout:not(.multi) .body{font-size:calc(32px*var(--s));max-width:820px}
.t-callout:only-child .callout-row,.t-callout:first-child:nth-last-child(2) .callout-row{display:block}
`

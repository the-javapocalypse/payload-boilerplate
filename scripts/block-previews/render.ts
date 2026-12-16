import path from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * Pure HTML builders for the Add block drawer thumbnails. Each block is drawn as a miniature of the
 * real frontend section, with sample copy and the shared stock photos. The drawer shows a card at
 * about 231x151 CSS px, so the canvas is 440x288 CSS px (rendered at 2x): type is sized for that
 * reduction. Look matches the preset previews: deep black / warm ivory, champagne hairlines, a
 * high-contrast serif for display type and a light sans for the rest.
 */

export const WIDTH = 440
export const HEIGHT = 288
export const SCALE = 2
export const PHOTO_DIR = path.resolve('public/presets/photos')

const photo = (file: string, pos = 'center') =>
  `background-image:url('${pathToFileURL(path.join(PHOTO_DIR, file)).href}');background-position:${pos}`

const PHOTOS = {
  cliff: 'clifftop-sea.jpg',
  desert: 'desert-suite.jpg',
  dining: 'dining.jpg',
  pool: 'sunset-pool.jpg',
  terrace: 'terrace-loungers.jpg',
} as const

const rule = '<span class="rule"></span>'
const btn = (text: string, cls = '') => `<span class="btn ${cls}">${text}</span>`
const img = (file: string, cls = '', pos = 'center') => `<div class="img ${cls}" style="${photo(file, pos)}"></div>`

type Look = { body: string; tone: 'dark' | 'ivory'; cls?: string }

const looks: Record<string, Look> = {
  text: {
    tone: 'ivory',
    body: `<div class="pad stack">${rule}<h2 class="display">A slower way to see Lisbon</h2>
      <p class="body">Start at the river and let the tram do the climbing. By noon the light turns amber on the tiles, and every café doorway looks like an invitation.</p>
      <p class="body">Stay for the second coffee. It is <b>always</b> worth it.</p></div>`,
  },
  image: {
    tone: 'ivory',
    body: `<div class="pad fill-col"><div class="frame-img">${img(PHOTOS.terrace)}</div>
      <p class="caption">Morning on the terrace, Comporta</p></div>`,
  },
  pullQuote: {
    tone: 'ivory',
    body: `<div class="pad center-col"><span class="mark">&ldquo;</span>
      <p class="display italic big">The best trips begin the moment you stop checking your inbox.</p>
      <div class="attr">${rule}<span>Elena Marsh, Editor</span></div></div>`,
  },
  callout: {
    tone: 'ivory',
    body: `<div class="pad center-col left"><div class="callout"><span class="bignum">01</span>
      <div><h2 class="display">Pack light, stay longer</h2>
      <p class="body">One bag, three outfits and a good book. Everything else is on the way.</p></div></div></div>`,
  },
  twoColumns: {
    tone: 'ivory',
    body: `<div class="pad center-col"><div class="cols"><div class="col"><span class="num">I</span>
      <p class="body">Arrive in the afternoon, when the harbour is quiet and the fishermen are mending nets.</p></div>
      <span class="vrule"></span><div class="col"><span class="num">II</span>
      <p class="body">Leave at dawn, when the boats go out and the whole bay turns the colour of pearl.</p></div></div></div>`,
  },
  gallery: {
    tone: 'dark',
    body: `<div class="pad stack gal"><div class="gal-head"><div>${rule}<h2 class="display">Four days on the coast</h2></div>
      ${btn('View all')}</div><div class="frames">
      <figure>${img(PHOTOS.cliff)}<figcaption>Cliff path</figcaption></figure>
      <figure>${img(PHOTOS.pool, '', 'center 60%')}<figcaption>Pool at dusk</figcaption></figure>
      <figure>${img(PHOTOS.dining)}<figcaption>Dinner for two</figcaption></figure></div></div>`,
  },
  intro: {
    tone: 'ivory',
    body: `<div class="pad intro"><div class="intro-copy">${rule}<h2 class="display">Out of office, still at work</h2>
      <p class="body">A short standfirst sits beside the picture, the way a magazine opens a story.</p></div>
      <div class="intro-media"><div class="offset"></div>${img(PHOTOS.terrace, '', '30% center')}</div></div>`,
  },
  coverBanner: {
    tone: 'dark',
    body: `${img(PHOTOS.dining, 'abs')}<div class="shade"></div>
      <div class="pad bottom"><span class="eyebrow">The Magazine</span><h2 class="display huge">Close the laptop. Keep the byline.</h2>${btn('Read the notes', 'gold-o')}</div>`,
  },
  callToAction: {
    tone: 'dark',
    body: `<div class="pad center-col mid"><span class="orn">&#9670;</span><h2 class="display big">Join the private list</h2>
      <p class="body">New destinations and quiet openings, before anyone else hears.</p>${btn('Request an invitation', 'gold')}</div>`,
  },
  formBlock: {
    tone: 'ivory',
    body: `<div class="pad stack form"><h2 class="display">Stay in the loop</h2>
      <p class="body">One short letter, every Sunday. No spam, ever.</p>
      <div class="field"><label>Name</label><span>Amelia Hart</span></div>
      <div class="field"><label>Email</label><span>amelia@example.com</span></div>${btn('Subscribe', 'ink')}</div>`,
  },
  embed: {
    tone: 'dark',
    body: `<div class="pad fill-col"><div class="video">${img(PHOTOS.pool, 'abs')}<div class="shade2"></div>
      <span class="play"><i></i></span><div class="bar"><span class="prog"></span></div></div>
      <p class="caption lt">Sunset sail, 2:14</p></div>`,
  },
  html: {
    tone: 'dark',
    cls: 'code',
    body: `<div class="pad stack"><div class="dots"><i></i><i></i><i></i></div><pre><span class="c">&lt;!-- Custom HTML --&gt;</span>
<span class="t">&lt;div</span> <span class="a">class</span>=<span class="s">"note"</span><span class="t">&gt;</span>
  <span class="t">&lt;h3&gt;</span>Open daily<span class="t">&lt;/h3&gt;</span>
  <span class="t">&lt;p&gt;</span>Table for two at 8pm<span class="t">&lt;/p&gt;</span>
  <span class="t">&lt;a</span> <span class="a">href</span>=<span class="s">"/book"</span><span class="t">&gt;</span>Book<span class="t">&lt;/a&gt;</span>
<span class="t">&lt;/div&gt;</span></pre></div>`,
  },
  adSlot: {
    tone: 'ivory',
    body: `<div class="pad ad-wrap"><div class="ad-lines"><i class="w9"></i><i class="w8"></i><i class="w9"></i><i class="w5"></i></div>
      <div class="ad"><span class="ad-tag">Advertisement</span>${img(PHOTOS.cliff, 'abs')}<div class="shade2"></div>
      <div class="ad-copy"><b>Maison Azur</b><span>Escape to the Riviera</span></div></div></div>`,
  },
  reusableBlock: {
    tone: 'ivory',
    body: `<div class="pad center-col mid"><div class="synced"><span class="chip"><svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 8a5 5 0 0 1 8.5-3.5L13 6M13 3v3h-3M13 8a5 5 0 0 1-8.5 3.5L3 10M3 13v-3h3"/></svg>Synced pattern</span>
      <h2 class="display">Subscribe to the Dispatch</h2><p class="body">Used on 12 pages. Edit once, update everywhere.</p>${btn('Sign up', 'gold')}</div></div>`,
  },
  hero: {
    tone: 'dark',
    body: `${img(PHOTOS.cliff, 'abs')}<div class="shade3"></div>
      <div class="pad center-col mid light"><span class="eyebrow">The Winter Issue</span><h2 class="display huge">Where should we take you?</h2>
      <div class="search"><span>Search destinations</span><i>&rarr;</i></div></div><span class="cue">&#8964;</span>`,
  },
  featureCircles: {
    tone: 'ivory',
    body: `<div class="pad stack fc"><span class="eyebrow dk">Featured</span><div class="circles">
      <div><div class="img circ" style="${photo(PHOTOS.cliff)}"></div><small>Hotels</small><b>Cliffside stays</b></div>
      <div><div class="img circ" style="${photo(PHOTOS.dining)}"></div><small>Food</small><b>Tables worth it</b></div>
      <div><div class="img circ" style="${photo(PHOTOS.pool, 'center 60%')}"></div><small>Spas</small><b>Slow mornings</b></div>
      <div><div class="img circ" style="${photo(PHOTOS.desert)}"></div><small>Deserts</small><b>Open skies</b></div></div></div>`,
  },
  latestPosts: {
    tone: 'ivory',
    body: `<div class="pad stack lp"><div class="lp-head"><div><span class="eyebrow dk">Editor&rsquo;s picks</span><h2 class="display">Latest stories</h2></div><span class="link">View all &rarr;</span></div>
      <div class="cards">
      <div class="card">${img(PHOTOS.terrace)}<small>Hotels</small><b>Quiet terraces of the south</b></div>
      <div class="card">${img(PHOTOS.desert)}<small>Escapes</small><b>A suite in the dunes</b></div>
      <div class="card">${img(PHOTOS.dining, '', 'center 40%')}<small>Food</small><b>Dinner by candlelight</b></div></div></div>`,
  },
}

export const blockSlugs = Object.keys(looks)

export function renderBlockPreview(slug: string): string {
  const look = looks[slug]
  if (!look) throw new Error(`No preview defined for block "${slug}"`)
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head>
<body><main class="${look.tone} ${look.cls ?? ''}">${look.body}<div class="frame"></div></main></body></html>`
}

const CSS = `
:root{--gold:#b8955a;--goldl:#d4b77f;--ivory:#f5f0e6;--ink:#15130f;--black:#0c0b09}
*{box-sizing:border-box;margin:0;padding:0}
body{width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;background:#0c0b09;
  font-family:'Avenir Next','Helvetica Neue',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
main{position:relative;width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden}
.frame{position:absolute;inset:7px;border:.6px solid rgba(212,183,127,.55);pointer-events:none}
.dark{background:radial-gradient(120% 100% at 80% 0%,#1d1a15 0%,var(--black) 60%);color:#f1ebe0}
.ivory{background:radial-gradient(110% 120% at 20% 0%,#fbf8f1 0%,var(--ivory) 55%,#ebe3d3 100%);color:var(--ink)}
.pad{position:relative;height:100%;padding:30px 36px;display:flex;flex-direction:column;justify-content:center}
.stack{justify-content:center}
.fill-col{justify-content:center;gap:10px}
.center-col{justify-content:center}.center-col.mid{align-items:center;text-align:center}
.bottom{justify-content:flex-end;padding-bottom:34px}
.display{font-family:'Didot','Bodoni 72','Playfair Display',Georgia,serif;font-weight:400;font-size:27px;line-height:1.06;letter-spacing:-.01em}
.display.big{font-size:31px}.display.huge{font-size:35px;max-width:340px}
.italic{font-style:italic}
.body{font-weight:400;font-size:12.5px;line-height:1.42;opacity:.82;margin-top:9px}
.body b{font-weight:700}
.dark .body{opacity:.9}
.rule{display:block;width:26px;height:1px;background:var(--gold);margin-bottom:11px}
.eyebrow{font-size:8.5px;letter-spacing:.28em;text-transform:uppercase;color:var(--goldl);margin-bottom:9px;display:block}
.eyebrow.dk{color:#8c6d3a}
.btn{display:inline-block;align-self:flex-start;margin-top:13px;padding:6px 14px;border:1px solid var(--gold);font-size:8.5px;letter-spacing:.24em;text-transform:uppercase}
.center-col.mid .btn{align-self:center}
.dark .btn{color:var(--goldl);border-color:var(--goldl)}
.btn.gold{background:var(--gold);color:#14110c;border-color:var(--gold)}
.dark .btn.gold{color:#14110c}
.btn.ink{background:var(--ink);color:#f5f0e6;border-color:var(--ink)}
.btn.gold-o{color:#f6f0e4;border-color:#f6f0e4}
.img{background-size:cover}
.img.abs{position:absolute;inset:0}
.shade{position:absolute;inset:0;background:linear-gradient(95deg,rgba(8,7,6,.85) 0%,rgba(8,7,6,.5) 55%,rgba(8,7,6,.1) 100%),linear-gradient(0deg,rgba(8,7,6,.55),transparent 55%)}
.shade2{position:absolute;inset:0;background:linear-gradient(0deg,rgba(8,7,6,.7),rgba(8,7,6,.05) 60%)}
.shade3{position:absolute;inset:0;background:rgba(8,7,6,.45)}
.caption{font-family:'Didot','Bodoni 72',Georgia,serif;font-style:italic;font-size:13px;text-align:center;opacity:.85}
.caption.lt{color:#f1ebe0}
.frame-img{flex:1;min-height:0;display:flex;box-shadow:0 6px 16px rgba(0,0,0,.2)}
.frame-img .img{flex:1}
/* pull quote */
.mark{font-family:'Didot',Georgia,serif;font-size:70px;line-height:.55;color:var(--gold);display:block;margin-bottom:6px}
.attr{display:flex;align-items:center;gap:9px;margin-top:13px;font-size:8.5px;letter-spacing:.24em;text-transform:uppercase}
.attr .rule{margin:0;width:22px}
/* callout */
.callout{display:flex;gap:16px;align-items:flex-start;border-left:2px solid var(--gold);padding-left:16px}
.bignum{font-family:'Didot',Georgia,serif;font-style:italic;font-size:46px;line-height:.9;color:var(--gold)}
.callout .display{font-size:22px}
/* columns */
.cols{display:flex;gap:18px;align-items:stretch}
.col{flex:1}.vrule{width:1px;background:var(--gold);opacity:.7}
.num{display:block;font-family:'Didot',Georgia,serif;font-style:italic;color:var(--gold);font-size:22px}
.cols .body{font-size:13px}
/* gallery */
.gal{gap:12px;padding-top:26px;padding-bottom:26px}
.gal-head{display:flex;justify-content:space-between;align-items:flex-end;gap:10px}
.gal-head .display{font-size:22px;max-width:230px}.gal-head .rule{margin-bottom:8px}.gal-head .btn{margin:0;white-space:nowrap}
.frames{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;flex:1;min-height:0}
.frames figure{display:flex;flex-direction:column;min-height:0}.frames .img{flex:1}
.frames figcaption{font-family:'Didot',Georgia,serif;font-style:italic;font-size:11px;margin-top:5px;opacity:.9}
/* intro */
.intro{flex-direction:row;align-items:center;gap:26px}
.intro-copy{flex:1.35}.intro .display{font-size:27px}
.intro-media{position:relative;flex:1;height:78%}.intro-media .img{position:absolute;inset:0}
.offset{position:absolute;inset:-7px 7px 7px -7px;border:1px solid var(--gold)}
/* cover / hero */
.eyebrow+.display{margin-top:0}
.pad.light{color:#f6f0e4}.pad.light .eyebrow{color:#f0dcae}
.search{display:flex;justify-content:space-between;align-items:center;width:250px;margin-top:14px;padding:8px 14px;background:rgba(255,255,255,.94);color:#555;font-size:11px;border-radius:99px}
.search i{font-style:normal;color:var(--gold);font-size:14px}
.cue{position:absolute;left:0;right:0;bottom:12px;text-align:center;color:#f6f0e4;font-size:18px;line-height:1}
/* cta */
.orn{color:var(--gold);font-size:11px;margin-bottom:11px}
.center-col.mid .body{max-width:300px}
/* form */
.form{gap:0}.form .display{font-size:25px}
.field{margin-top:9px;border-bottom:1px solid rgba(21,19,15,.35);padding-bottom:4px;display:flex;flex-direction:column}
.field label{font-size:7.5px;letter-spacing:.22em;text-transform:uppercase;color:#8c6d3a}
.field span{font-size:12px;margin-top:2px}
/* embed */
.video{position:relative;flex:1;min-height:0;border:1px solid rgba(212,183,127,.5);overflow:hidden}
.play{position:absolute;left:50%;top:46%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,255,255,.92);display:flex;align-items:center;justify-content:center}
.play i{border-left:14px solid #15130f;border-top:9px solid transparent;border-bottom:9px solid transparent;margin-left:4px}
.bar{position:absolute;left:10px;right:10px;bottom:9px;height:3px;background:rgba(255,255,255,.4)}.prog{display:block;width:38%;height:100%;background:var(--goldl)}
/* html */
.code{background:#14161c}
.dots{display:flex;gap:5px;margin-bottom:10px}.dots i{width:7px;height:7px;border-radius:50%;background:#4a4f5c}
pre{font-family:'SF Mono',Menlo,Consolas,monospace;font-size:11.5px;line-height:1.55;color:#d7dae0;white-space:pre}
pre .c{color:#7f8794}pre .t{color:#e7a36b}pre .a{color:#8fc4ff}pre .s{color:#a6d98a}
/* ad slot */
.ad-wrap{flex-direction:row;align-items:center;gap:22px}
.ad-lines{flex:1;display:flex;flex-direction:column;gap:9px}
.ad-lines i{display:block;height:7px;background:rgba(21,19,15,.18);border-radius:2px}
.w9{width:95%}.w8{width:80%}.w5{width:55%}
.ad{position:relative;flex:0 0 180px;height:150px;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,.25);border:1px solid rgba(21,19,15,.2)}
.ad-tag{position:absolute;top:0;left:0;z-index:2;background:rgba(255,255,255,.9);color:#444;font-size:7px;letter-spacing:.16em;text-transform:uppercase;padding:3px 6px}
.ad-copy{position:absolute;left:11px;right:11px;bottom:11px;display:flex;flex-direction:column;color:#fff}
.ad-copy b{font-family:'Didot',Georgia,serif;font-weight:400;font-size:22px;line-height:1}.ad-copy span{font-size:10px;margin-top:4px;opacity:.9}
/* synced pattern */
.synced{position:relative;display:flex;flex-direction:column;align-items:center;border:1.5px dashed var(--gold);padding:30px 26px 18px;max-width:340px}
.synced .display{font-size:24px}
.chip{position:absolute;top:-9px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:4px;white-space:nowrap;background:#6b4fbb;color:#fff;font-size:8.5px;letter-spacing:.08em;padding:3px 9px;border-radius:99px;text-transform:uppercase}
/* feature circles */
.fc{align-items:stretch;gap:2px}
.circles{display:flex;gap:12px;justify-content:space-between;text-align:center}
.circles>div{flex:1;display:flex;flex-direction:column;align-items:center}
.circ{width:76px;height:76px;border-radius:50%;margin-bottom:9px;box-shadow:0 0 0 2px var(--ivory),0 0 0 3px var(--gold)}
.circles small{font-size:7.5px;letter-spacing:.2em;text-transform:uppercase;color:#8c6d3a}
.circles b{font-family:'Didot',Georgia,serif;font-weight:400;font-size:13px;line-height:1.1;margin-top:3px}
/* latest posts */
.lp{gap:11px}
.lp-head{display:flex;justify-content:space-between;align-items:flex-end}.lp-head .display{font-size:24px}.lp-head .eyebrow{margin-bottom:4px}
.link{font-size:9px;letter-spacing:.14em;text-transform:uppercase;color:#8c6d3a;border-bottom:1px solid var(--gold)}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:11px}
.card{display:flex;flex-direction:column}.card .img{height:84px;margin-bottom:6px}
.card small{font-size:7px;letter-spacing:.2em;text-transform:uppercase;color:#8c6d3a}
.card b{font-family:'Didot',Georgia,serif;font-weight:400;font-size:12.5px;line-height:1.1;margin-top:2px}
`

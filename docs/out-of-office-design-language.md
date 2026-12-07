# Out of Office — design language

Captured from [https://www.itp.com/brands/out-of-office/](https://www.itp.com/brands/out-of-office/) on 1 December 2026.

The page is a single brand profile on the ITP Media Group corporate site (WordPress, theme `itp-corp` by Big Bite). The brand page does not introduce its own palette. It uses the corporate theme’s type, colour, and components, then stretches the layout wider than the theme’s default reading column and fills it with full-bleed travel photography.

Computed values below are from a 1440×900 desktop viewport unless a range is given.

## Character

Quiet, high-contrast, and editorial. The interface is almost only black and white. Colour lives in the photographs. Type does the branding: a heavy italic display serif for headlines, a light geometric sans for everything you read, and a tiny tracked-out sans for buttons.

Surfaces are flat. Photography is rectangular, uncropped by masks, and butted into tight gutters. Sections stack vertically with large white pauses. Nothing is carded, shadowed, or rounded except the buttons (4px) and the country-menu dropdown (14px).

## Page structure

Desktop, top to bottom:

1. **Header.** ITP logo at left, two-line hamburger at right. Below it, a country bar separated by a 1px black rule: Hong Kong, India, KSA, Lebanon, Malaysia, Singapore, UAE, UK, with 4px black dots between names.
2. **Hero.** Full-bleed resort photograph, 1026px tall. A white **Media kit** button sits in the bottom-right corner. No headline on the image, and the colour wash on the cover is at zero opacity, so the photo is unscrimmed.
3. **Cover filmstrip.** Six portrait magazine covers in one row, pulled up 20px so they overlap the hero. Each cover carries the three-circle OOO mark.
4. **Intro.** 50/50 split. Left: “OUT OF OFFICE”, a map-pin “UAE” label, then a light paragraph. Right: one architectural photograph.
5. **Triptych.** Three cropped travel photographs in a row, then a centred headline, “TRAVEL AS AN ART FORM”, and a centred deck.
6. **Channels.** Five equal columns: Digital, Print, Social, Video, Events. Each is a short photo (190px), a small uppercase label, and a centred caption.
7. **Audience.** Centred headline “REACHING EVERY KIND OF TRAVELLER” and a wide centred paragraph, then two image-and-text rows and one text-and-image row. Feature titles are small italic display type, not large headlines.
8. **Close.** “EVERY JOURNEY BEGINS HERE” with a paragraph and an outline **Media kit** button on the left, a photograph on the right, then a centred outline **Explore our brands** button.
9. **Footer.** A thin decorative image, then a black field. Outlined Impact category words on the left (B2B, Gaming, Hospitality, ITP Live, Luxury, Newsroom, Sport). A compact link column on the right (site links, “Follow us”, LinkedIn, Instagram). Centred white ITP logo, then a 9.6px copyright and legal line.

The header scrolls away with the page. It is not sticky on this template.

## Colour

The page uses two inks. Theme accent colours exist and are unused here.

| Token | Value | Role on this page |
| --- | --- | --- |
| Base | `#FFFFFF` | Page background, hero button fill, footer logo |
| Contrast | `#111111` | Text, rules, button borders, hamburger, country dots |
| Black | `#000000` | Footer background, country-bar rule |
| White | `#FFFFFF` | Footer type, hero button fill |

Unused theme accents, present in the global palette but not on this page: `#FFEE58`, `#F6CFF4`, `#503AA8`, `#686868`, `#FBFAF3`.

One extra UI colour lives in the theme stylesheet, not the palette: country-bar hover and the active country are `#0071DC` at weight 800.

Cover blocks declare fallback background colours (`#80918c`, `#b3b3b6`, `#8c9a94`, `#baa890`, `#9c6a53`, `#8c7365`, `#b07e58`, `#65513e`, `#9e6f4b`). On the hero the dim amount is 0, so the wash does not show. The others sit behind photographs.

Links inherit `currentColor` and are not underlined. Footer category links are white outline type that fills solid white on hover.

## Typography

`text-wrap: pretty` is set on headings, paragraphs, blockquotes, and captions.

### Families

| Family | Classification | Used for |
| --- | --- | --- |
| Concrette XL Trial | High-contrast display serif | Headings, the overlay menu. Always italic, weight 900, uppercase |
| Manrope | Geometric sans, variable 200–800 | Body, country bar, buttons. Body is weight 300 |
| Albert Sans | Geometric sans | Channel labels (h4): weight 800, roman, uppercase |
| Impact | System gothic | Footer categories and the small footer nav |
| Archivo Narrow | Condensed gothic | Footer social links, weight 700 |
| Fira Code | Monospace, variable 300–700 | Loaded by the theme, not used on this page |

Concrette is served from the theme as a trial cut (`concrette-xl-trial`), with 200 roman, 600 roman, 600 italic, and 900 italic. The page only uses 900 italic. Replacing it needs a licensed display serif of similar contrast and italic slant; the trial files are not a production font.

All faces use `font-display: fallback`.

### Roles at 1440px

| Role | Family | Size | Weight | Style | Line height | Tracking | Case | Align |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Body, intro, feature copy | Manrope | 18px | 300 | roman | 25.2px (1.4) | −0.1px | sentence | left, or centre for decks |
| Channel captions | Manrope | 14px | 300 | roman | 19.6px (1.4) | −0.1px | sentence | centre |
| Page title (h1) and section titles (h2) | Concrette XL Trial | 48px | 900 | italic | 54px (1.125) | −0.1px | uppercase | h1 left, h2 centre |
| Feature titles (h3) | Concrette XL Trial | 22px | 900 | italic | 24.75px (1.125) | −0.1px | uppercase | left |
| Channel labels (h4) | Albert Sans | 14px | 800 | roman | 15.75px (1.125) | −0.1px | uppercase | centre |
| Buttons | Manrope | 11.2px (0.7rem) | 600 | roman | 15.68px | 2px | uppercase | centre |
| Location (“UAE”) | Manrope | 14px | 600 | roman | 1 | — | as written | beside a 20×17 map pin |
| Country bar | Manrope | 16px | 500 | roman | 22.4px | −0.1px | uppercase | centre |
| Overlay menu | Concrette XL Trial | 28–32px (`x-large`) | 900 | italic | 1.125 | −0.1px | uppercase | right |
| Footer categories | Impact | 56px | 300 (the face is already black) | roman | 56px (1) | −0.1px | uppercase | right, outline stroke |
| Footer nav | Impact | 14px | 300 | roman | 19.6px | −0.1px | as written | left |
| “Follow us” | Impact | 18px | 700 | roman | 1.4 | −0.1px | uppercase | left |
| Social links | Archivo Narrow | 14px | 700 | roman | 19.6px | −0.1px | uppercase | left |
| Copyright and legal | Manrope | 9.6px (0.6rem) | 400, legal links bold | roman | — | — | sentence | centre |

Headings h1–h6 share the Concrette italic 900 uppercase treatment. h4 is the exception: it switches to Albert Sans, roman, weight 800, and stays uppercase. h5 and h6 are defined (small size, h6 at weight 700 and 1.4px tracking) and are not used on this page.

### Fluid sizes

The theme scales type from a 320px viewport. Formula: `clamp(min, min + (1vw - 0.2rem) * slope, max)`.

| Token | Clamp | Range |
| --- | --- | --- |
| Small | `0.875rem` | 14px |
| Medium | `clamp(1rem, 1rem + ((1vw - 0.2rem) * 0.196), 1.125rem)` | 16–18px |
| Large | `clamp(1.125rem, 1.125rem + ((1vw - 0.2rem) * 0.392), 1.375rem)` | 18–22px |
| X-large | `clamp(1.75rem, 1.75rem + ((1vw - 0.2rem) * 0.392), 2rem)` | 28–32px |
| XX-large | `clamp(2.15rem, 2.15rem + ((1vw - 0.2rem) * 1.333), 3rem)` | 34.4–48px |

The h1 uses XX-large. The section h2s also use XX-large, so at desktop the page title and the section titles are the same size. Feature h3s use Large, which is why “SMART TRAVEL, BEAUTIFULLY TOLD” reads as a label rather than a headline.

Footer categories use their own clamp: `clamp(1.976rem, 1.976rem + ((1vw - 0.2rem) * 2.391), 3.5rem)` (31.6–56px). Country items use `clamp(0.875rem, 0.875rem + ((1vw - 0.2rem) * 0.196), 1rem)` (14–16px).

## Spacing

| Token | Value |
| --- | --- |
| 20 | 10px |
| 30 | 20px |
| 40 | 30px |
| 50 | `clamp(30px, 5vw, 50px)` |
| 60 | `clamp(30px, 7vw, 70px)` |
| 70 | `clamp(50px, 7vw, 90px)` |
| 80 | `clamp(70px, 10vw, 140px)` |

Default block gap is `1.2rem`. Column gap is spacing 50. Button groups gap 16px.

How the page spends it:

- Page inset, left and right: spacing 50.
- Header padding: spacing 30, with an extra spacing 40 inset on the logo row.
- Country bar: 1rem top and bottom, 1px solid `#000` along the top.
- Hero padding: spacing 60 on all sides. Min-height 1026px.
- Cover filmstrip: −20px top margin, 10px between covers.
- Intro block: spacing 80 top and bottom.
- Triptych, channel section, and the “reaching” section: spacing 60 top and bottom.
- Channel photos: 190px min-height, spacing 30 below each photo.
- Feature rows: spacing 20 above the text column.
- Closing CTA block: spacing 40 above the columns, spacing 30 on the group.
- Footer black field: spacing 60 top and bottom. 108px spacer between the nav list and “Follow us”. Logo block margin: spacing 70.

## Layout

Theme defaults, then what this page overrides:

| Measure | Value | Where |
| --- | --- | --- |
| Content size | 645px | Theme default. This page does not use it for its sections |
| Wide size | 1340px | Theme default |
| Gallery group | 1330px, centred | The three-photo triptych |
| Intro, channels, features, close | up to 2000px | Those groups set a 2000px constrained width |
| Hero and footer | full bleed | `alignfull` |

The intro is two 50% columns. The channel row is five equal columns. Feature rows are two columns, image beside text, alternating sides. The last feature (“Curious minds”) puts a 770px-tall photograph on the left and the text on the right.

Photographs are square-cornered. The triptych crops mixed portraits and landscapes to one row height. The cover filmstrip keeps portrait frames (about 4:5).

## Components

### Buttons

Two variants. Both are Manrope 11.2px, weight 600, 2px tracking, uppercase, 4px radius, 20px vertical padding, about 36px horizontal padding.

| Variant | Fill | Text | Border | Where |
| --- | --- | --- | --- | --- |
| Inverse | `#FFFFFF` | `#111111` | none | Bottom-right of the hero |
| Outline | transparent | `#111111` | 1px solid `#111111` | “Every journey” and “Explore our brands” |

Filled-button hover mixes the contrast colour to 85% (a softer black) and keeps white text. Outline hover lays a 5% contrast wash over the transparent fill. Focus ring is `#686868`, 2px offset.

Below 782px the hero button is hidden and a full-width Media kit button is shown under the cover filmstrip.

### Header

- Logo: ITP master logo, 166×55.
- Menu control: two horizontal bars, 24×24, always visible. It opens a full-viewport overlay with a `#111111` background, white Concrette italic links, right aligned: Home, About, Brands, Home Made, Partnerships, Careers, Contact. Close icon is a 24px cross.
- Country bar: eight uppercase names, weight 500, centred, separated by 4px black discs (the discs are links with `font-size: 0` and `border-radius: 100%`). Hover and active: `#0071DC`, weight 800, no underline.
- Dropdown: white panel, 14px radius, 1px `#CCCC` border, a 30×14 arrow, min-width 250px. Brand rows are left aligned with a 44px logo at 60% opacity and a 1.25rem gap. “View all brands” is weight 700 and ends with a small arrow.

### Cover filmstrip

Swiper slider. Desktop: 6 covers, gap 10px. At 700px: 3. Below that: 2.5, so the next cover peeks in, with pagination dots centred underneath. The active dot is `#111111`. Dots sit in normal flow, not over the covers.

### Footer outline type

Category links use a 1px stroke in the current colour and a transparent fill (`-webkit-text-stroke-width: 1px`, `-webkit-text-fill-color: transparent`). Hover and focus fill the letters over 0.1s. Line-height is 1, so the stack is tight. The column is right aligned.

### Location

A map-pin SVG (20×17, sitting 3px below the cap height) plus the word “UAE”. The label is 14px, weight 600, 15px below the title.

## Imagery

Photography is the only colour and the main brand signal: luxury travel, architecture, pools, coast, dining, portraiture. Treatment is straight editorial — no duotone, no gradient scrim, no rounded mask, no caption.

Magazine covers in the filmstrip are the brand’s own: a white three-circle mark at the top, small “OUT OF OFFICE” type at the bottom, full-bleed photography behind.

The footer is separated from the white page by a full-bleed decorative strip (`footer-top`), then drops to solid black. The footer logo is the white ITP master lockup at 298px wide.

## Motion

Little of it, and none of it is a page-load sequence.

- Outline footer words fill in over 0.1s.
- Filled buttons ease to an 85% black.
- Country names change colour on hover. Dropdowns open on hover and on click.
- The cover row is a touch slider with static pagination.
- A theme class can hide a fixed header with `transform 0.3s ease-in-out`. This page does not use that header.
- Image-reveal animation is disabled under `prefers-reduced-motion`.

## Responsive behaviour

| Breakpoint | What changes |
| --- | --- |
| ≥ 1000px | 6 covers |
| 782px and up | Columns stay side by side. Hero Media kit is visible. The under-slider Media kit is hidden |
| 700–999px | 3 covers |
| ≤ 781px | Columns stack. Hero button hides. A full-width Media kit shows under the covers. Cover row margin becomes 1.2rem instead of −20px. Footer columns are marked not to stack |
| < 700px | 2.5 covers and pagination dots |
| ≤ 949px | Country bar becomes a horizontal scroller with 25×40 arrow buttons |

Page side padding never goes below 30px or above 50px. Display type shrinks with the fluid clamps above; it is not a separate mobile scale.

## What not to carry over

- The blue “We’re offline” chat bubble is a third-party overlay, not part of the page design.
- Theme shadows (`6px 6px 9px rgba(0,0,0,0.2)` and the deeper, sharp, and crisp presets) are defined and unused here. The page is flat.
- Fira Code, the yellow/pink/purple accents, and the 645px reading column are theme defaults this page does not express.
- Concrette XL Trial is a trial font. A production build needs a licensed replacement or a licensed cut of Concrette.

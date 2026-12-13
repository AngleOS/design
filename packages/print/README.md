# @angleos/print

Press-ready physical brand assets and desk mockups generated directly from `@angleos/brand` and any `@angleos/brand/manifest` client brand. Nothing in this package bundles client data or client fixtures.

## Business cards

Each run produces a 2-page vector PDF (front on page 1, back on page 2), a 1600×1000 studio desk mockup PNG, and trimmed front/back SVGs:

- **Trim sizes:** US `3.5 × 2 in` (`252 × 144 pt`, `88.9 × 50.8 mm`) and ISO/EU `85 × 55 mm` (`240.94 × 155.91 pt`).
- **Press geometry:** `0.125 in` (`9 pt` / `3.175 mm`) bleed on all four sides (`/BleedBox`), exact `/TrimBox`, `0.125 in` safe area (`/ArtBox`), and `0.25 pt` registration-black crop marks outside the bleed gutter (`/MediaBox`).
- **Outlined fonts:** every character is converted to cubic Bezier paths with `opentype.js` before writing the PDF or SVG. The PDF has zero `/Font` dictionaries, so print RIPs render identical typography without font substitution.
- **Person fields:** reuses `@angleos/brand/signature` (`name`, `title`, `email`, `phone` / `phones`, `site`).

## Die-cut stickers

Each run generates die-cut stickers in four shapes (`icon`, `horizontal`, `badge`, `motif`) plus a 1600×1100 studio die-cut sticker-sheet mockup:

- **Shapes:**
  - `icon`: contoured die-cut hugging the brand icon (up to 3 in wide)
  - `horizontal`: contoured die-cut hugging the horizontal lockup (4 in wide)
  - `badge`: 3 × 3 in (`216 × 216 pt`) circular die-cut badge with concentric framing and brand domain
  - `motif`: 3.5 × 2.25 in (`252 × 162 pt`) die-cut featuring the brand's line/petals/contour motif and lockup
- **Cut contour (`CutContour`):**
  - **PDF 1.5:** separate `/OCG` layers (`Artwork` and `CutContour`), plus a named `/Separation /CutContour /DeviceCMYK` spot colour (100% magenta `C0 M100 Y0 K0`) stroked at `0.25 pt` with overprint (`/OP true`), `0.125 in` (`9 pt`) bleed outside the cut contour, and zero `/Font` objects.
  - **SVG:** separate `Artwork` (`Bleed` + `Foreground`) and `CutContour` layers with `<path id="cut-contour" data-cut-contour="true" stroke="#EC008C" stroke-width="0.25"/>`.
- **300 DPI PNG:** transparent PNG clipped to the exact `CutContour` boundary (no cut line baked into the print image) with a PNG `pHYs` chunk set to `300 DPI` (`11811 px/m`).
- **Sticker-sheet mockup:** studio flat-lay SVG + PNG placing all four die-cut stickers onto a matte vinyl backing liner.

## CLI

Install `@angleos/print` alongside `@angleos/brand` and run through `angle-brand print` (or directly as `angleos-print`):

```sh
angle-brand print card \
  --brand angle \
  --person person.json \
  --colourway night \
  --size us \
  --out ./out/cards

angle-brand print sticker \
  --brand angle \
  --colourway night \
  --out ./out/stickers
```

For Angle Games or a client brand manifest (`brand/brand.json` validated by `createBrand()`):

```sh
angle-brand print card --brand angle-games --person person.json --colourway dusk --out ./out/cards
angle-brand print card --brand ./brand/brand.json --person person.json --colourway light --size eu --out ./out/cards
angle-brand print sticker --brand angle-games --colourway dusk --out ./out/stickers
angle-brand print sticker --brand ./brand/brand.json --colourway dark --shape all --out ./out/stickers
```

`card` flags:

| Flag | Default | Description |
|---|---|---|
| `--brand` | required | `angle`, `angle-games`, or path to a `brand.json` (or its directory) |
| `--person` | required | JSON file with `{ name, title, email, phone, site }` (or `phones`) |
| `--out` | required | Output directory for PDF, mockup PNG, and trimmed SVGs |
| `--colourway` | brand flagship | Approved solid-ground colourway (`night` or `paper` for Angle) |
| `--size` | `us` | `us` (`3.5 × 2 in`) or `eu` (`85 × 55 mm`) |
| `--color-mode` | `cmyk` | `cmyk` (DeviceCMYK, default) or `rgb` (DeviceRGB for digital print portals) |
| `--mockup-width` | `1600` | Mockup PNG width in pixels (`200`–`6000`) |

`sticker` flags:

| Flag | Default | Description |
|---|---|---|
| `--brand` | required | `angle`, `angle-games`, or path to a `brand.json` (or its directory) |
| `--out` | required | Output directory for PDFs, CutContour SVGs, 300 DPI PNGs, and sheet mockup |
| `--shape` | `all` | `all`, `icon`, `horizontal`, `badge`, or `motif` |
| `--colourway` | brand flagship | Approved solid-ground colourway (`night` or `paper` for Angle) |
| `--color-mode` | `cmyk` | `cmyk` (DeviceCMYK, default) or `rgb` (DeviceRGB) |
| `--dpi` | `300` | Raster PNG density in DPI (`72`–`1200`, written to PNG `pHYs`) |
| `--mockup-width` | `1600` | Sheet mockup PNG width in pixels (`200`–`6000`) |

## Brand-rule enforcement

Every card render calls `assertCardBrandRules()` and every sticker render calls `assertStickerBrandRules()`, throwing `PrintBrandRuleError` on any violation:

- `UNAPPROVED_COLOURWAY`: colourway is not listed in the brand's `colourways` or has no solid paper/vinyl ground (mono overlays are for photos).
- `UNDERSIZED_LOGO`: logo width in points falls below `brand.rules.minWidth` (`96 px = 72 pt = 1.0 in` for Angle horizontal).
- `CLEAR_SPACE_BREACH`: logo sits closer to a trim edge, cut contour, or foreground element than required (`1 cap height` for Angle, `CLEAR` in `@angleos/brand`).
- `LOGO_RULE_VIOLATION`: Pear (`#E3EF26`) text on a white or light ground, any text below WCAG AA `4.5:1` contrast, or a logo mark/wordmark below `3:1` contrast against the ground.
- `SAFE_AREA_BREACH`: any foreground card element extends outside the `0.125 in` safe inset.
- `CUT_CONTOUR_BREACH`: sticker cut contour is missing, unclosed, overlaps artwork, or provides less clearance than required.

## CMYK and colour management

`@angleos/print` emits **DeviceCMYK** by default (`--color-mode cmyk`), with an optional **DeviceRGB** export (`--color-mode rgb`) for online digital print vendors (such as Moo or Canva Print) whose RIP pipelines expect sRGB PDFs and apply their own press ICC profile.

### Why DeviceCMYK with calibrated Angle values

Naive sRGB-to-CMYK conversion breaks dark brand grounds and electric accents in two ways:
1. Near-black grounds produce either weak single-channel black (`K95`, which prints charcoal) or over-inked 360%+ mixes that scuff on matte stock.
2. Out-of-gamut accents pick up unwanted magenta or black contamination and turn muddy.

`@angleos/print` ships calibrated SWOP/GRACoL Coated CMYK values for Angle's palette (Total Area Coverage capped at 280%) and converts client brand hexes through a 280% TAC-capped GCR transform:

| Angle swatch | Hex | Process CMYK (`@angleos/print`) | Spot ink (Pantone) | Notes |
|---|---|---|---|---|
| **Night** | `#07120F` | `C75 M55 Y60 K90` (280% TAC) | None | Deep forest obsidian rich black; avoids over-inking on matte/soft-touch stock |
| **Pear** | `#E3EF26` | `C14 M0 Y92 K0` | **Pantone 387 C** (or **388 C**) | Zero magenta and zero black keeps process chartreuse clean |
| **Castleton Green** | `#145237` | `C85 M30 Y75 K35` | **Pantone 343 C** | Well inside CMYK gamut |
| **Jet** | `#2C2C2C` | `C20 M15 Y15 K82` | None | Neutral dark grey |
| **Silver** | `#C8C8C8` | `C0 M0 Y0 K22` | None | Clean single-channel light grey |
| **White** | `#FFFFFF` | `C0 M0 Y0 K0` | None | Paper knock-out |

### How Pear shifts in print

Pear (`#E3EF26`) is an electric chartreuse that sits **outside the 4-colour process CMYK gamut** (SWOP v2, GRACoL 2013, FOGRA39). Under 4-colour CMYK printing:

- **Coated or satin stock (recommended for Night cards):** Pear shifts slightly warmer and less luminous (closer to bright lemon-lime than neon screen chartreuse). Our `C14 M0 Y92 K0` formula omits magenta and black to prevent olive muddying.
- **Uncoated matte cotton stock:** ink absorbs into the fibres and Pear drops further in brightness and chroma. Prefer the `paper` colourway (Castleton Green `#145237` + Night `#07120F`, both inside CMYK gamut) on uncoated paper, or specify **Pantone 387 C / 388 C** (or HP Indigo 6-colour fluorescent yellow-green) as a spot plate on flagship runs.
- **Online digital vendors (Moo, Vistaprint, Jukebox):** if the vendor asks for sRGB PDFs and converts via its own wide-gamut digital press profile (HP Indigo / Canon DreamLabo), pass `--color-mode rgb` so the RIP maps `#E3EF26` directly into its extended ink set.

## Programmatic API

```js
import { renderBusinessCard, renderCardDeskMockupSvg } from "@angleos/print";
import { loadPrintBrand, loadPrintFonts, renderSvgToPngAsync } from "@angleos/print/node";

const brand = loadPrintBrand("angle"); // or "angle-games" or "./brand/brand.json"
const fonts = loadPrintFonts(brand);

const card = renderBusinessCard({
  brand,
  colourway: "night",
  size: "us",
  colorMode: "cmyk",
  fonts,
  person: {
    name: "Colton Moore",
    title: "Founder & Principal Engineer",
    email: "colton@anglehq.net",
    phone: "+1 (512) 555-0194",
    site: "anglehq.net",
  },
});

const mockupSvg = renderCardDeskMockupSvg({
  frontSvg: card.frontSvg,
  backSvg: card.backSvg,
  size: "us",
  groundHex: brand.colourways.night.groundHex,
});
const mockupPng = await renderSvgToPngAsync(mockupSvg, { width: 1600 });
```

`@angleos/print` (the default export) has zero `node:*` imports and runs identically in browsers (Storybook's **Print & Merch / Business cards** and **Print & Merch / Die-cut stickers** sections call it directly to download the exact same PDF bytes the CLI writes). Nothing in `@angleos/print` is published to the CDN.

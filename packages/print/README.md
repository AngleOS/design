# @angleos/print

Press-ready physical brand assets and studio mockups generated directly from `@angleos/brand` and any `@angleos/brand/manifest` client brand. Nothing in this package bundles client data or client fixtures.

## Business cards

Each run produces a 2-page vector PDF (front on page 1, back on page 2), a 1600×1000 studio desk mockup PNG, and trimmed front/back SVGs:

- **Trim sizes:** US `3.5 × 2 in` (`252 × 144 pt`, `88.9 × 50.8 mm`) and ISO/EU `85 × 55 mm` (`240.94 × 155.91 pt`).
- **Press geometry:** `0.125 in` (`9 pt` / `3.175 mm`) bleed on all four sides (`/BleedBox`), exact `/TrimBox`, `0.125 in` safe area (`/ArtBox`), and `0.25 pt` registration-black crop marks outside the bleed gutter (`/MediaBox`).
- **Outlined fonts:** every character is converted to cubic Bezier paths with `opentype.js` before writing the PDF or SVG. The PDF has zero `/Font` dictionaries, so print RIPs render identical typography without font substitution.
- **Person fields:** reuses `@angleos/brand/signature` (`name`, `title`, `email`, `phone` / `phones`, `site`).

## Apparel: T-shirts, polos, and hats

### T-shirts (DTG / DTF)

Generates transparent print files sized to Printful's print areas plus a 1600×1200 studio tee mockup PNG:

- **Placements:** `left-chest` (`4 × 4 in`, `1200 × 1200 px` at 300 DPI), `full-front` (`12 × 16 in`, `3600 × 4800 px` at 300 DPI), and `back` (`12 × 16 in`, `3600 × 4800 px` at 300 DPI).
- **Outputs:** transparent RGBA PNG at 300 DPI (with embedded `pHYs` `11811 px/m` DPI metadata), transparent vector SVG, 1:1 physical-scale vector PDF (outlined fonts, `sRGB` by default or `CMYK` via `--color-mode cmyk`), and front/back studio tee mockup PNG.

### Polos and hats (embroidery)

Generates flat, digitizer-ready embroidery variants from the brand's vector marks plus a 1600×1200 studio polo or hat mockup PNG:

- **Hoop areas and minimums:**
  - Polo (`left-chest`): `4.0 × 4.0 in` hoop; minimum width `2.5 in` horizontal / `1.5 in` vertical or icon.
  - Hat (`front-panel`): `4.5 × 2.25 in` hoop; minimum width `2.25 in` horizontal / `1.5 in` vertical or icon.
- **Embroidery rules (`assertEmbroideryRules`):** 1–3 flat thread colours, zero gradients, filters, masks, or opacity fades (line-motif fades are excluded), minimum line/stroke width `0.05 in` (`1.27 mm` / `3.6 pt`), minimum negative-space gap `0.04 in` (`1.0 mm` / `2.88 pt`), and `>= 3:1` thread contrast on the garment blank.
- **Thread-colour mapping:** maps each embroidery colour (and the full brand palette reference) to **Madeira Polyneon 40** (`--thread-chart madeira`, default) or **Isacord 40 Polyester** (`--thread-chart isacord`) via CIE Lab Delta E. Madeira matches flag whether each thread belongs to Printful's 15-colour standard set (`--printful-only` restricts matches to those 15 threads).
- **Outputs:** flat digitizer vector SVG (`-embroidery.svg`), 2-page digitizer PDF (`-embroidery.pdf`: Page 1 holds 1:1 physical-scale artwork, Page 2 holds the spec and thread swatch sheet), thread lists (`-threads.txt`, `-threads.json`), and garment mockup PNG (`-mockup.png`). DST/PES stitch files are digitized by the vendor and are out of scope.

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
# Business cards
angle-brand print card --brand angle --person person.json --colourway night --size us --out ./out/cards

# T-shirts (left-chest, full-front, back, or all)
angle-brand print tee --brand angle --placement all --colourway night --out ./out/tees
angle-brand print tee --brand ./brand/brand.json --placement left-chest --colourway light --out ./out/tees

# Polos and hats (flat embroidery SVG/PDF + Madeira or Isacord thread list + mockup PNG)
angle-brand print polo --brand angle --colourway night --thread-chart madeira --out ./out/polos
angle-brand print hat --brand ./brand/brand.json --colourway dark --thread-chart isacord --out ./out/hats

# Die-cut stickers (all four shapes or one shape)
angle-brand print sticker --brand angle --colourway night --out ./out/stickers
angle-brand print sticker --brand ./brand/brand.json --colourway dark --shape all --out ./out/stickers
```

Common flags:

| Flag | Applies to | Default | Description |
|---|---|---|---|
| `--brand` | all | required | `angle`, `angle-games`, or path to a `brand.json` (or its directory) |
| `--out` | all | required | Output directory for production files and mockup PNGs |
| `--colourway` | all | brand flagship | Approved colourway (`night`, `paper`, `castleton`, `mono-white`, etc.) |
| `--person` | `card` | required | JSON file with `{ name, title, email, phone, site }` (or `phones`) |
| `--size` | `card` | `us` | `us` (`3.5 × 2 in`) or `eu` (`85 × 55 mm`) |
| `--placement` | `tee` | `full-front` | `left-chest`, `full-front`, `back`, or `all` |
| `--lockup` | `tee`, `polo`, `hat` | `horizontal` | `horizontal`, `vertical`, or `icon` |
| `--garment-hex` | `tee`, `polo`, `hat` | colourway ground | Garment blank hex (`#RRGGBB`) or preset (`black`, `white`, `navy`, `charcoal`, `forest`, `cream`) |
| `--thread-chart` | `polo`, `hat` | `madeira` | `madeira` (Madeira Polyneon 40) or `isacord` (Isacord 40 Polyester) |
| `--printful-only` | `polo`, `hat` | `false` | Restrict Madeira matching to Printful's 15-colour standard thread palette |
| `--width-in` | `polo`, `hat` | area default | Override physical embroidery width in inches (validated against minimums and hoop size) |
| `--shape` | `sticker` | `all` | `all`, `icon`, `horizontal`, `badge`, or `motif` |
| `--dpi` | `tee`, `sticker` | `300` | Raster PNG density (`72`–`600` for `tee`, `72`–`1200` for `sticker`, written to PNG `pHYs`) |
| `--color-mode` | `card`, `tee`, `sticker` | `cmyk` (`card`, `sticker`), `rgb` (`tee`) | `cmyk` (DeviceCMYK) or `rgb` (DeviceRGB) |
| `--mockup-width` | all | `1600` | Mockup PNG width in pixels (`200`–`6000`) |

## Brand-rule enforcement

Every render validates its product rules (`assertCardBrandRules`, `assertStickerBrandRules`, `assertEmbroideryRules`) and throws `PrintBrandRuleError` on any violation:

- **Cards, apparel, and stickers:** `UNAPPROVED_COLOURWAY`, `UNDERSIZED_LOGO`, `CLEAR_SPACE_BREACH` (against trim edge, cut contour, or surrounding elements), `LOGO_RULE_VIOLATION` (Pear `#E3EF26` text on light grounds, text under WCAG AA `4.5:1`, logo or thread under `3:1` against ground/garment), `SAFE_AREA_BREACH`, and `CUT_CONTOUR_BREACH` (missing, unclosed, or insufficient cut-contour clearance on stickers).
- **Embroidery (`assertEmbroideryRules`):** `EMBROIDERY_GRADIENT_FORBIDDEN` (gradients, filters, masks, or opacity fades), `EMBROIDERY_TOO_MANY_COLORS` / `EMBROIDERY_NO_COLORS` (must be 1–3 flat colours), `EMBROIDERY_STROKE_TOO_THIN` (`< 0.05 in` / `3.6 pt`), `EMBROIDERY_GAP_TOO_NARROW` (`< 0.04 in` / `2.88 pt`), and `EMBROIDERY_UNDERSIZED` / `EMBROIDERY_OVERSIZED` (outside polo left-chest or hat front-panel bounds).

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

`@angleos/print` (the default export) has zero `node:*` imports and runs identically in browsers (Storybook's **Print & Merch** stories — **Business cards**, **T-shirts**, **Polos**, **Hats**, and **Die-cut stickers** — call it directly to download the exact same PDF bytes the CLI writes). Nothing in `@angleos/print` is published to the CDN.

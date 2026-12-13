// @angleos/print/node — Node-only helpers: loading brands via @angleos/brand/manifest,
// loading TTF/OTF fonts from disk with opentype.js, rendering SVG mockups and 300 DPI print PNGs via @resvg/resvg-js,
// and writing complete production bundles (business cards, tees, polos, hats, stickers) to disk.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import v8 from "node:v8";
import vm from "node:vm";
import { Resvg } from "@resvg/resvg-js";
import opentype from "opentype.js";
import { angleBrand, createBrand } from "@angleos/brand/manifest";
import { angleGamesPrintBrand } from "./brands.mjs";
import { renderBusinessCard } from "./card.mjs";
import { renderCardDeskMockupSvg, renderStickerSheetMockupSvg } from "./mockup.mjs";
import { setPngDpi } from "./png-dpi.mjs";
import { STICKER_DPI, STICKER_SHAPES, renderStickerSet } from "./sticker.mjs";
import { TEE_PRINT_DPI, injectPngDpi, renderTeePrint } from "./apparel.mjs";
import { renderEmbroideryVariant } from "./embroidery.mjs";
import { renderHatMockupSvg, renderPoloMockupSvg, renderTeeMockupSvg } from "./apparel-mockup.mjs";

const brandPkgDir = dirname(fileURLToPath(import.meta.resolve("@angleos/brand/package.json")));

/** Default bundled OFL TTF font files shipped in @angleos/brand/fonts/. */
export const BUNDLED_FONT_PATHS = Object.freeze({
  michroma: join(brandPkgDir, "fonts/michroma/Michroma-Regular.ttf"),
  geistRegular: join(brandPkgDir, "fonts/geist/Geist-Regular.ttf"),
  geistMedium: join(brandPkgDir, "fonts/geist/Geist-Medium.ttf"),
  geistSemiBold: join(brandPkgDir, "fonts/geist/Geist-SemiBold.ttf"),
  geistBold: join(brandPkgDir, "fonts/geist/Geist-Bold.ttf"),
  geistMonoRegular: join(brandPkgDir, "fonts/geist/GeistMono-Regular.ttf"),
  geistMonoMedium: join(brandPkgDir, "fonts/geist/GeistMono-Medium.ttf"),
  nunitoSemiBold: join(brandPkgDir, "fonts/nunito/Nunito-SemiBold.ttf"),
  nunitoBold: join(brandPkgDir, "fonts/nunito/Nunito-Bold.ttf"),
});

const fontCache = new Map();

/** Loads and caches an opentype.js Font from a TTF/OTF file path. */
export function loadFontFile(filePath) {
  const abs = resolve(filePath);
  if (fontCache.has(abs)) return fontCache.get(abs);
  const buf = readFileSync(abs);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const font = opentype.parse(ab);
  fontCache.set(abs, font);
  return font;
}

/** Picks the first readable TTF/OTF file from a brand font role entry, matching preferred weight if possible. */
function pickBrandFontFile(brand, role, preferredPattern) {
  const entry = (brand?.fonts ?? []).find((f) => f.role === role);
  const candidates = (entry?.files ?? []).filter((f) => /\.(?:ttf|otf)$/i.test(f) && existsSync(f));
  if (candidates.length === 0) return undefined;
  if (preferredPattern) {
    const match = candidates.find((f) => preferredPattern.test(f));
    if (match) return match;
  }
  return candidates[0];
}

/**
 * Loads the `{ display, sans, mono }` opentype.js font set for `brand`.
 * Uses the brand's own TTF/OTF files when present, falling back to @angleos/brand's bundled OFL fonts
 * (Michroma / Geist / Geist Mono, or Nunito for Angle Games) when a client manifest lists system fonts with `files: []`.
 */
export function loadPrintFonts(brand) {
  const isAngle = brand?.slug === "angle";
  const isAngleGames = brand?.slug === "angle-games";

  const displayPath =
    pickBrandFontFile(brand, "display", /Bold|SemiBold|Regular/i) ??
    (isAngle
      ? BUNDLED_FONT_PATHS.michroma
      : isAngleGames
        ? BUNDLED_FONT_PATHS.nunitoBold
        : BUNDLED_FONT_PATHS.geistSemiBold);

  const sansPath =
    pickBrandFontFile(brand, "sans", /Regular/i) ?? BUNDLED_FONT_PATHS.geistRegular;

  const monoPath =
    pickBrandFontFile(brand, "mono", /Regular/i) ?? BUNDLED_FONT_PATHS.geistMonoRegular;

  return {
    display: loadFontFile(displayPath),
    sans: loadFontFile(sansPath),
    mono: loadFontFile(monoPath),
  };
}

/**
 * Loads a PrintBrand from:
 * - `"angle"` -> `angleBrand().toPrint()` from `@angleos/brand/manifest`
 * - `"angle-games"` -> `angleGamesPrintBrand()` wired to `@angleos/brand`'s Nunito + Geist fonts
 * - a path to `brand.json` or a directory containing `brand.json` -> `createBrand(manifest, { baseDir }).toPrint()`
 */
export function loadPrintBrand(brandSpec) {
  const raw = String(brandSpec ?? "").trim();
  if (!raw || raw.toLowerCase() === "angle") {
    return angleBrand().toPrint();
  }
  if (raw.toLowerCase() === "angle-games") {
    return angleGamesPrintBrand({
      fontFiles: {
        display: [BUNDLED_FONT_PATHS.nunitoBold, BUNDLED_FONT_PATHS.nunitoSemiBold],
        sans: [BUNDLED_FONT_PATHS.geistRegular, BUNDLED_FONT_PATHS.geistMedium],
        mono: [BUNDLED_FONT_PATHS.geistMonoRegular],
      },
    });
  }

  const target = resolve(raw);
  if (!existsSync(target)) {
    throw new Error(`Brand path not found: ${brandSpec}`);
  }
  const st = statSync(target);
  const manifestPath = st.isDirectory() ? join(target, "brand.json") : target;
  if (!existsSync(manifestPath)) {
    throw new Error(`Brand manifest not found: ${manifestPath}`);
  }
  const baseDir = dirname(manifestPath);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  return createBrand(manifest, { baseDir }).toPrint();
}

let collect;
function gc() {
  if (!collect) {
    if (typeof globalThis.gc === "function") {
      collect = globalThis.gc;
    } else {
      v8.setFlagsFromString("--expose_gc");
      collect = vm.runInNewContext("gc");
    }
  }
  collect();
}

/** Renders an SVG string (such as a desk mockup) to a PNG Buffer using @resvg/resvg-js. */
export function renderSvgToPng(svg, { width = 1600 } = {}) {
  const r = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    font: { loadSystemFonts: false },
    shapeRendering: 2,
    textRendering: 2,
  });
  return r.render().asPng();
}

/** Memory-bounded async wrapper around `renderSvgToPng` (reclaims resvg N-API pixmaps between renders). */
export async function renderSvgToPngAsync(svg, opts) {
  try {
    return renderSvgToPng(svg, opts);
  } finally {
    gc();
    await new Promise((r) => setImmediate(r));
  }
}

/**
 * Generates a full business card production bundle (vector PDF + desk mockup PNG + trimmed SVGs)
 * and writes them into `outDir`.
 */
export async function generateBusinessCardFiles({
  brand: brandSpec,
  person,
  colourway,
  size = "us",
  colorMode = "cmyk",
  outDir,
  mockupWidth = 1600,
}) {
  const brand = typeof brandSpec === "string" ? loadPrintBrand(brandSpec) : brandSpec;
  const fonts = loadPrintFonts(brand);

  const card = renderBusinessCard({
    brand,
    person,
    colourway,
    size,
    colorMode,
    fonts,
  });

  const cw = brand.colourways[card.meta.colourway];
  const mockupSvg = renderCardDeskMockupSvg({
    frontSvg: card.frontSvg,
    backSvg: card.backSvg,
    size: card.meta.size,
    groundHex: cw.groundHex,
    title: `${brand.name} business card mockup — ${card.meta.person.name}`,
  });
  const mockupPng = await renderSvgToPngAsync(mockupSvg, { width: mockupWidth });

  const base = card.meta.filenameBase;
  const paths = outDir
    ? {
        pdf: join(outDir, `${base}.pdf`),
        mockupPng: join(outDir, `${base}-mockup.png`),
        frontSvg: join(outDir, `${base}-front.svg`),
        backSvg: join(outDir, `${base}-back.svg`),
      }
    : undefined;

  if (outDir && paths) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(paths.pdf, card.pdf);
    writeFileSync(paths.mockupPng, mockupPng);
    writeFileSync(paths.frontSvg, card.frontSvg);
    writeFileSync(paths.backSvg, card.backSvg);
  }

  return {
    ...card,
    mockupSvg,
    mockupPng,
    paths,
  };
}

/**
 * Renders a trimmed die-cut sticker SVG to a transparent PNG Buffer at `dpi` (default 300 DPI)
 * with an embedded PNG `pHYs` DPI metadata chunk.
 */
export async function renderStickerToPngAsync(sticker, { dpi = sticker?.meta?.dpi ?? STICKER_DPI } = {}) {
  const width = Math.max(1, Math.round((sticker.cutContour.bbox.w / 72) * dpi));
  const raw = await renderSvgToPngAsync(sticker.trimmedSvg, { width });
  return Buffer.from(setPngDpi(raw, dpi));
}

/**
 * Generates a full die-cut sticker production bundle for one or all four shapes (`icon`, `horizontal`, `badge`, `motif`):
 * - Per shape: vector PDF with `CutContour` spot/layer, vector SVG with `CutContour` layer, and 300 DPI transparent PNG
 * - Sheet mockup: studio flat-lay die-cut sticker-sheet mockup SVG + PNG
 */
export async function generateStickerFiles({
  brand: brandSpec,
  shape = "all",
  colourway,
  colorMode = "cmyk",
  dpi = STICKER_DPI,
  outDir,
  mockupWidth = 1600,
}) {
  const brand = typeof brandSpec === "string" ? loadPrintBrand(brandSpec) : brandSpec;
  const fonts = loadPrintFonts(brand);

  const requestedShapes =
    Array.isArray(shape)
      ? shape
      : String(shape).trim().toLowerCase() === "all"
        ? [...STICKER_SHAPES]
        : [shape];

  const set = renderStickerSet({
    brand,
    colourway,
    colorMode,
    dpi,
    shapes: requestedShapes,
    fonts,
  });

  const pngs = {};
  for (const key of set.shapes) {
    pngs[key] = await renderStickerToPngAsync(set.stickers[key], { dpi });
  }

  const cw = brand.colourways[set.colourway];
  const orderedStickers = set.shapes.map((k) => set.stickers[k]);
  const mockupSvg = renderStickerSheetMockupSvg({
    stickers: orderedStickers,
    groundHex: cw.groundHex,
    title: `${brand.name} die-cut sticker sheet mockup (${set.colourway})`,
  });
  const mockupPng = await renderSvgToPngAsync(mockupSvg, { width: mockupWidth });

  let paths;
  if (outDir) {
    mkdirSync(outDir, { recursive: true });
    const shapePaths = {};
    for (const key of set.shapes) {
      const st = set.stickers[key];
      const base = st.meta.filenameBase;
      const pdfPath = join(outDir, `${base}.pdf`);
      const svgPath = join(outDir, `${base}.svg`);
      const pngPath = join(outDir, `${base}-${dpi}dpi.png`);
      writeFileSync(pdfPath, st.pdf);
      writeFileSync(svgPath, st.cutSvg);
      writeFileSync(pngPath, pngs[key]);
      shapePaths[key] = { pdf: pdfPath, svg: svgPath, png: pngPath };
    }
    const mockupBase = set.shapes.length === 1 ? set.stickers[set.shapes[0]].meta.filenameBase : set.sheetFilenameBase;
    const mockupPngPath = join(outDir, `${mockupBase}-sheet-mockup.png`);
    const mockupSvgPath = join(outDir, `${mockupBase}-sheet-mockup.svg`);
    writeFileSync(mockupPngPath, mockupPng);
    writeFileSync(mockupSvgPath, mockupSvg);
    paths = {
      shapes: shapePaths,
      mockupPng: mockupPngPath,
      mockupSvg: mockupSvgPath,
    };
  }

  return {
    ...set,
    pngs,
    mockupSvg,
    mockupPng,
    paths,
  };
}

/**
 * Generates a complete T-shirt production bundle for one placement (`left-chest`, `full-front`, or `back`):
 * - 300 DPI transparent PNG at exact vendor print-area dimensions (`1200×1200` or `3600×4800`) with `pHYs` DPI chunk
 * - Transparent vector print SVG (outlined fonts)
 * - 1:1 physical-scale vector print PDF (outlined fonts)
 * - Studio T-shirt mockup PNG
 */
export async function generateTeeFiles({
  brand: brandSpec,
  colourway,
  placement = "full-front",
  lockup,
  garmentHex,
  colorMode = "rgb",
  dpi = TEE_PRINT_DPI,
  outDir,
  mockupWidth = 1600,
}) {
  const brand = typeof brandSpec === "string" ? loadPrintBrand(brandSpec) : brandSpec;
  const fonts = loadPrintFonts(brand);

  const tee = renderTeePrint({
    brand,
    colourway,
    placement,
    lockup,
    garmentHex,
    colorMode,
    dpi,
    fonts,
  });

  // Render transparent 300 DPI PNG at exact vendor print-area pixel width, embedding pHYs DPI metadata.
  const rawPrintPng = await renderSvgToPngAsync(tee.svg, { width: tee.meta.printAreaPx.width });
  const printPng = Buffer.from(injectPngDpi(rawPrintPng, dpi));

  const mockupSvg = renderTeeMockupSvg({
    artworkSvg: tee.svg,
    placement: tee.meta.placement,
    garmentHex: tee.meta.garmentHex,
    title: `${brand.name} T-shirt mockup (${tee.meta.placementLabel}) — ${tee.meta.colourway}`,
  });
  const mockupPng = await renderSvgToPngAsync(mockupSvg, { width: mockupWidth });

  const base = tee.meta.filenameBase;
  const paths = outDir
    ? {
        png: join(outDir, `${base}.png`),
        svg: join(outDir, `${base}.svg`),
        pdf: join(outDir, `${base}.pdf`),
        mockupPng: join(outDir, `${base}-mockup.png`),
      }
    : undefined;

  if (outDir && paths) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(paths.png, printPng);
    writeFileSync(paths.svg, tee.svg);
    writeFileSync(paths.pdf, tee.pdf);
    writeFileSync(paths.mockupPng, mockupPng);
  }

  return {
    ...tee,
    printPng,
    mockupSvg,
    mockupPng,
    paths,
  };
}

/**
 * Generates an embroidery digitizer bundle for a polo (left chest) or hat (front panel):
 * - Flat 1–3 thread embroidery vector SVG
 * - 2-page digitizer PDF (Page 1: 1:1 hoop artwork; Page 2: spec sheet & Madeira/Isacord thread chart)
 * - Thread-colour list JSON (`-threads.json`) and plain text (`-threads.txt`)
 * - Studio garment mockup PNG
 */
export async function generateEmbroideryFiles({
  brand: brandSpec,
  product = "polo",
  colourway,
  lockup = "horizontal",
  threadChart = "madeira",
  printfulOnly = false,
  garmentHex,
  widthIn,
  outDir,
  mockupWidth = 1600,
}) {
  const brand = typeof brandSpec === "string" ? loadPrintBrand(brandSpec) : brandSpec;
  const fonts = loadPrintFonts(brand);

  const embroidery = renderEmbroideryVariant({
    brand,
    product,
    colourway,
    lockup,
    threadChart,
    printfulOnly,
    garmentHex,
    widthIn,
    fonts,
  });

  const mockupSvg =
    product === "hat"
      ? renderHatMockupSvg({
          artworkSvg: embroidery.svg,
          garmentHex: embroidery.meta.garmentHex,
          title: `${brand.name} hat mockup — ${embroidery.meta.colourway}`,
        })
      : renderPoloMockupSvg({
          artworkSvg: embroidery.svg,
          garmentHex: embroidery.meta.garmentHex,
          title: `${brand.name} polo mockup — ${embroidery.meta.colourway}`,
        });
  const mockupPng = await renderSvgToPngAsync(mockupSvg, { width: mockupWidth });

  const base = embroidery.meta.filenameBase;
  const paths = outDir
    ? {
        svg: join(outDir, `${base}-embroidery.svg`),
        pdf: join(outDir, `${base}-embroidery.pdf`),
        threadsJson: join(outDir, `${base}-threads.json`),
        threadsTxt: join(outDir, `${base}-threads.txt`),
        mockupPng: join(outDir, `${base}-mockup.png`),
      }
    : undefined;

  if (outDir && paths) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(paths.svg, embroidery.svg);
    writeFileSync(paths.pdf, embroidery.pdf);
    writeFileSync(paths.threadsJson, embroidery.threadListJson + "\n");
    writeFileSync(paths.threadsTxt, embroidery.threadListText);
    writeFileSync(paths.mockupPng, mockupPng);
  }

  return {
    ...embroidery,
    mockupSvg,
    mockupPng,
    paths,
  };
}

/** Generates a polo left-chest embroidery production bundle and studio mockup PNG. */
export function generatePoloFiles(options) {
  return generateEmbroideryFiles({ ...options, product: "polo" });
}

/** Generates a hat front-panel embroidery production bundle and studio mockup PNG. */
export function generateHatFiles(options) {
  return generateEmbroideryFiles({ ...options, product: "hat" });
}

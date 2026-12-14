// Apparel production file renderers for T-shirts (DTG/DTF left-chest, full-front, back)
// plus PNG 300 DPI pHYs chunk injection for exact vendor print-area specs.
// Pure JS (runs identically in Node CLI and Storybook browser).
import { defaultCardColourway } from "./brands.mjs";
import { contrast, isDarkHex, normalizeHex } from "./color.mjs";
import {
  availableApparelLockups,
  renderEmbroideryVariant,
  resolveBrandLogoSvg,
  resolveGarmentHex,
} from "./embroidery.mjs";
import { writeVectorPdf } from "./pdf.mjs";
import {
  PRINT_CONTRAST,
  PT_PER_IN,
  PrintBrandRuleError,
  assertApprovedColourway,
  assertClearSpace,
  assertMinLogoWidth,
  requiredClearSpacePt,
} from "./rules.mjs";
import {
  commandsToSvgPath,
  fmt,
  outlineText,
  parseSvgToVectorShapes,
  transformCommands,
} from "./svg-vector.mjs";

const esc = (s) => String(s).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]);

/** Default DTG/DTF print DPI (300 DPI recommended by Printful and Printify). */
export const TEE_PRINT_DPI = 300;

/**
 * Printful-aligned T-shirt DTG/DTF print areas (matching kb/Print kit ordering.md):
 * - left-chest: 4 × 4 in (1200 × 1200 px at 300 DPI)
 * - full-front: 12 × 16 in (3600 × 4800 px at 300 DPI)
 * - back:       12 × 16 in (3600 × 4800 px at 300 DPI)
 */
export const TEE_PLACEMENTS = Object.freeze({
  "left-chest": Object.freeze({
    id: "left-chest",
    label: "Left chest",
    widthIn: 4,
    heightIn: 4,
    widthPt: 4 * PT_PER_IN, // 288 pt
    heightPt: 4 * PT_PER_IN, // 288 pt
    widthPx300: 4 * TEE_PRINT_DPI, // 1200 px
    heightPx300: 4 * TEE_PRINT_DPI, // 1200 px
    side: "front",
  }),
  "full-front": Object.freeze({
    id: "full-front",
    label: "Full front",
    widthIn: 12,
    heightIn: 16,
    widthPt: 12 * PT_PER_IN, // 864 pt
    heightPt: 16 * PT_PER_IN, // 1152 pt
    widthPx300: 12 * TEE_PRINT_DPI, // 3600 px
    heightPx300: 16 * TEE_PRINT_DPI, // 4800 px
    side: "front",
  }),
  back: Object.freeze({
    id: "back",
    label: "Back",
    widthIn: 12,
    heightIn: 16,
    widthPt: 12 * PT_PER_IN, // 864 pt
    heightPt: 16 * PT_PER_IN, // 1152 pt
    widthPx300: 12 * TEE_PRINT_DPI, // 3600 px
    heightPx300: 16 * TEE_PRINT_DPI, // 4800 px
    side: "back",
  }),
});

/** Resolves a tee placement name (`left-chest`, `full-front`, `back`). */
export function resolveTeePlacement(placement = "full-front") {
  const key = String(placement ?? "full-front").trim().toLowerCase();
  if (key === "left-chest" || key === "chest" || key === "pocket") return TEE_PLACEMENTS["left-chest"];
  if (key === "full-front" || key === "front") return TEE_PLACEMENTS["full-front"];
  if (key === "back" || key === "full-back") return TEE_PLACEMENTS.back;
  throw new Error(`Unsupported T-shirt placement ${JSON.stringify(placement)} (use "left-chest", "full-front", or "back")`);
}

/** Places a parsed brand logo SVG into a target bounding box `(x, y, width)` preserving exact aspect ratio. */
function placeLogoOps(svg, { x, y, width, fallbackFont }) {
  const parsed = parseSvgToVectorShapes(svg, { fallbackFont });
  const scale = width / parsed.viewBox.w;
  const height = parsed.viewBox.h * scale;
  const matrix = [scale, 0, 0, scale, x - parsed.viewBox.x * scale, y - parsed.viewBox.y * scale];
  const ops = parsed.shapes.map((s) => ({
    type: "path",
    commands: transformCommands(s.commands, matrix),
    fill: s.fill && s.fill !== "none" ? normalizeHex(s.fill) : "none",
    stroke: s.stroke && s.stroke !== "none" ? normalizeHex(s.stroke) : "none",
    strokeWidth: s.strokeWidth * scale,
    strokeLinecap: s.strokeLinecap,
    strokeLinejoin: s.strokeLinejoin,
  }));
  return { ops, box: { x, y, w: width, h: height } };
}

/**
 * Draws a crisp, DTG-safe architectural 45-degree diagonal graphic bar composition for Angle's back tee print
 * (zero fading gradients against unknown fabric weave, crisp flat solid ink bars echoing Angle's 45-deg language).
 */
function buildAngleBackGraphic({ areaW, topY, accentHex, secondaryHex }) {
  const ops = [];
  const barX = 108;
  const barW = areaW - 216;
  const bandH = 44;

  // Top & bottom architectural hairlines framing the 45-degree hatch band
  ops.push({ type: "line", x1: barX, y1: topY, x2: barX + barW, y2: topY, stroke: secondaryHex, strokeWidth: 2.2 });
  ops.push({ type: "line", x1: barX, y1: topY + bandH, x2: barX + barW, y2: topY + bandH, stroke: secondaryHex, strokeWidth: 2.2 });

  // Solid 45-degree rising parallel diagonal bars clipped to the band
  const clip = { x: barX, y: topY, w: barW, h: bandH };
  const step = 28;
  for (let dx = -bandH; dx < barW + bandH; dx += step) {
    ops.push({
      type: "line",
      x1: barX + dx,
      y1: topY + bandH,
      x2: barX + dx + bandH,
      y2: topY,
      stroke: accentHex,
      strokeWidth: 4.2,
      clip,
    });
  }

  // Left solid accent datum block
  ops.push({ type: "rect", x: barX, y: topY, w: 68, h: bandH, fill: accentHex });
  return { ops, box: { x: barX, y: topY, w: barW, h: bandH } };
}

/** Serializes transparent print ops into a standalone SVG with exact physical inches and zero <text>. */
function printOpsToSvg(ops, { widthPt, heightPt, title }) {
  const defs = [];
  const body = [];
  let clipId = 0;

  for (const op of ops) {
    let clipAttr = "";
    if (op.clip) {
      const id = `tp${clipId++}`;
      defs.push(
        `<clipPath id="${id}"><rect x="${fmt(op.clip.x)}" y="${fmt(op.clip.y)}" width="${fmt(op.clip.w)}" height="${fmt(op.clip.h)}"/></clipPath>`,
      );
      clipAttr = ` clip-path="url(#${id})"`;
    }
    const fill = op.fill && op.fill !== "none" ? op.fill : "none";
    const stroke = op.stroke && op.stroke !== "none" ? op.stroke : "none";
    const sw = stroke !== "none" ? ` stroke-width="${fmt(op.strokeWidth)}"` : "";
    const cap = stroke !== "none" && op.strokeLinecap ? ` stroke-linecap="${op.strokeLinecap}"` : "";
    const join = stroke !== "none" && op.strokeLinejoin ? ` stroke-linejoin="${op.strokeLinejoin}"` : "";

    if (op.type === "rect") {
      body.push(
        `<rect x="${fmt(op.x)}" y="${fmt(op.y)}" width="${fmt(op.w)}" height="${fmt(op.h)}" fill="${fill}" stroke="${stroke}"${sw}${clipAttr}/>`,
      );
    } else if (op.type === "line") {
      body.push(
        `<line x1="${fmt(op.x1)}" y1="${fmt(op.y1)}" x2="${fmt(op.x2)}" y2="${fmt(op.y2)}" stroke="${stroke}"${sw}${cap}${clipAttr}/>`,
      );
    } else if (op.type === "path") {
      body.push(
        `<path d="${commandsToSvgPath(op.commands)}" fill="${fill}" stroke="${stroke}"${sw}${cap}${join}${clipAttr}/>`,
      );
    }
  }

  const wIn = (widthPt / PT_PER_IN).toFixed(2);
  const hIn = (heightPt / PT_PER_IN).toFixed(2);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${wIn}in" height="${hIn}in" viewBox="0 0 ${fmt(widthPt)} ${fmt(heightPt)}" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>` +
    (defs.length > 0 ? `<defs>${defs.join("")}</defs>` : "") +
    body.join("") +
    `</svg>\n`
  );
}

/**
 * Renders transparent print-ready vector artwork (SVG + 1:1 physical-scale PDF) for a T-shirt placement
 * (`left-chest`, `full-front`, or `back`), ready for 300 DPI PNG rasterization.
 */
export function renderTeePrint({
  brand,
  colourway: requestedColourway,
  placement: placementInput = "full-front",
  lockup: requestedLockup,
  garmentHex: garmentHexOverride,
  colorMode = "rgb",
  dpi = TEE_PRINT_DPI,
  fonts,
}) {
  if (colorMode !== "cmyk" && colorMode !== "rgb") {
    throw new Error(`Unsupported colorMode ${JSON.stringify(colorMode)} (use "rgb" or "cmyk")`);
  }
  if (!Number.isFinite(dpi) || dpi < 72 || dpi > 600) {
    throw new Error(`Unsupported dpi ${JSON.stringify(dpi)} (expected 72..600)`);
  }
  const placement = resolveTeePlacement(placementInput);
  const colourway = requestedColourway ?? defaultCardColourway(brand);
  const cw = assertApprovedColourway(brand, colourway, { requireGround: false });
  const garmentHex = resolveGarmentHex(brand, colourway, garmentHexOverride);
  const validLockups = availableApparelLockups(brand);
  let lockup = "horizontal";
  if (requestedLockup !== undefined) {
    if (!validLockups.includes(requestedLockup)) {
      throw new Error(
        `${brand.name}: unsupported T-shirt lockup ${JSON.stringify(requestedLockup)} (available: ${validLockups.join(", ")})`,
      );
    }
    lockup = requestedLockup;
  }

  // Verify mark and wordmark contrast against the garment fabric (>= 3:1).
  const markHex = normalizeHex(cw.markHex);
  const wordHex = normalizeHex(cw.wordHex);
  for (const [role, fg] of [
    ["mark", markHex],
    ["wordmark", wordHex],
  ]) {
    const ratio = contrast(fg, garmentHex);
    if (ratio < PRINT_CONTRAST.logo) {
      throw new PrintBrandRuleError(
        "LOGO_RULE_VIOLATION",
        `${brand.name}: tee ${role} colour ${fg} on garment ${garmentHex} fails ${PRINT_CONTRAST.logo}:1 contrast (${ratio.toFixed(2)}:1)`,
        { brand: brand.slug, role, fg, bg: garmentHex, ratio, min: PRINT_CONTRAST.logo },
      );
    }
  }

  const areaW = placement.widthPt;
  const areaH = placement.heightPt;
  const areaBox = { x: 0, y: 0, w: areaW, h: areaH };
  const logoSvg = resolveBrandLogoSvg(brand, { lockup, colourway });
  const parsed = parseSvgToVectorShapes(logoSvg, { fallbackFont: fonts?.display });
  const aspect = parsed.viewBox.w / parsed.viewBox.h;

  // Clamps desired logo dimensions so both the logo and its required clear space on every side fit inside `(areaW, areaH)`.
  const clearPerPtW = requiredClearSpacePt(brand, lockup, 1, 1 / aspect);
  const fitLogoWidth = (desiredW, maxH) => {
    const maxWByClearX = (areaW - 2) / (1 + 2 * clearPerPtW);
    const maxWByClearY = (areaH - 2) / (1 / aspect + 2 * clearPerPtW);
    return Math.min(desiredW, maxH * aspect, maxWByClearX, maxWByClearY);
  };

  const ops = [];
  const obstacles = [];
  let logoBox;

  if (placement.id === "left-chest") {
    // 4 × 4 in chest pocket area: centered logo clamped to respect brand clear space inside 288 × 288 pt
    const desiredW = lockup === "horizontal" ? 236 : lockup === "vertical" ? 168 : 148;
    const logoW = fitLogoWidth(desiredW, 196);
    const logoH = logoW / aspect;
    const lx = (areaW - logoW) / 2;
    const ly = (areaH - logoH) / 2;
    const placed = placeLogoOps(logoSvg, { x: lx, y: ly, width: logoW, fallbackFont: fonts?.display });
    ops.push(...placed.ops);
    logoBox = placed.box;
  } else if (placement.id === "full-front") {
    // 12 × 16 in front print area: bold chest placement positioned in the upper-chest focal zone (never belly-low)
    const desiredW = lockup === "horizontal" ? 680 : lockup === "vertical" ? 440 : 380;
    const logoW = fitLogoWidth(desiredW, 420);
    const logoH = logoW / aspect;
    const clearPt = requiredClearSpacePt(brand, lockup, logoW, logoH);
    const lx = (areaW - logoW) / 2;
    const ly = Math.max(lockup === "horizontal" ? 220 : 180, clearPt + 2);
    const placed = placeLogoOps(logoSvg, { x: lx, y: ly, width: logoW, fallbackFont: fonts?.display });
    ops.push(...placed.ops);
    logoBox = placed.box;
  } else {
    // 12 × 16 in back print area: architectural upper-back lockup + brand graphic accent + domain line
    const desiredW = lockup === "horizontal" ? 620 : lockup === "vertical" ? 410 : 340;
    const logoW = fitLogoWidth(desiredW, 380);
    const logoH = logoW / aspect;
    const clearPt = requiredClearSpacePt(brand, lockup, logoW, logoH);
    const lx = (areaW - logoW) / 2;
    const ly = Math.max(196, clearPt + 2);
    const placed = placeLogoOps(logoSvg, { x: lx, y: ly, width: logoW, fallbackFont: fonts?.display });
    ops.push(...placed.ops);
    logoBox = placed.box;

    // Place architectural rule well below logo clear space
    const accentTopY = ly + logoH + Math.max(96, logoH * 0.85, clearPt + 24);
    if (brand.slug === "angle") {
      const band = buildAngleBackGraphic({
        areaW,
        topY: accentTopY,
        accentHex: markHex,
        secondaryHex: wordHex,
      });
      ops.push(...band.ops);
      obstacles.push({ ...band.box, label: "back hatch band" });
    } else {
      // Clean horizontal datum bar with left accent anchor for Angle Games and client brands
      const barX = 144;
      const barW = areaW - 288;
      ops.push({ type: "line", x1: barX, y1: accentTopY + 8, x2: barX + barW, y2: accentTopY + 8, stroke: wordHex, strokeWidth: 3 });
      ops.push({ type: "rect", x: barX, y: accentTopY, w: 84, h: 16, fill: markHex });
      obstacles.push({ x: barX, y: accentTopY, w: barW, h: 16, label: "back datum rule" });
    }

    // Subtle outlined domain line below the accent bar when the brand has a URL and mono font is available
    const domain = String(brand.url ?? "")
      .replace(/^https?:\/\//i, "")
      .replace(/\/+$/, "");
    if (domain && fonts?.mono) {
      const labelY = accentTopY + (brand.slug === "angle" ? 104 : 68);
      const textFill = contrast(wordHex, garmentHex) >= 4.5 ? wordHex : isDarkHex(garmentHex) ? "#FFFFFF" : "#111111";
      const domainOut = outlineText(fonts.mono, domain.toUpperCase(), {
        x: areaW / 2,
        y: labelY,
        fontSize: 28,
        trackingEm: 0.22,
        align: "center",
        kerning: false,
      });
      ops.push({ type: "path", commands: domainOut.commands, fill: textFill });
      obstacles.push({ ...domainOut.bbox, label: "back domain label" });
    }
  }

  // Enforce brand logo minimum width and clear space within the print area
  assertMinLogoWidth(brand, lockup, logoBox.w);
  assertClearSpace(brand, {
    lockup,
    logoBox,
    trimBox: areaBox,
    obstacles,
  });

  const svg = printOpsToSvg(ops, {
    widthPt: areaW,
    heightPt: areaH,
    title: `${brand.name} T-shirt print (${placement.label}) — ${colourway}`,
  });

  const pdf = writeVectorPdf({
    title: `${brand.name} T-Shirt Print (${placement.label})`,
    author: brand.name,
    mediaW: areaW,
    mediaH: areaH,
    bleedBox: areaBox,
    trimBox: areaBox,
    artBox: areaBox,
    colorMode,
    cropMarks: false,
    pages: [{ ops }],
  });

  const widthPx = Math.round(placement.widthIn * dpi);
  const heightPx = Math.round(placement.heightIn * dpi);
  const filenameBase = `${brand.slug}-tee-${placement.id}-${colourway}-${lockup}`;

  return {
    svg,
    pdf,
    ops,
    meta: {
      brand: brand.slug,
      brandName: brand.name,
      product: "tee",
      productLabel: "T-shirt",
      placement: placement.id,
      placementLabel: placement.label,
      side: placement.side,
      lockup,
      colourway,
      garmentHex,
      colorMode,
      dpi,
      printAreaIn: { width: placement.widthIn, height: placement.heightIn },
      printAreaPt: { w: areaW, h: areaH },
      printAreaPx: { width: widthPx, height: heightPx },
      filenameBase,
    },
  };
}

/** Convenience wrapper: renders a polo left-chest embroidery variant. */
export function renderPoloEmbroidery(options) {
  return renderEmbroideryVariant({ ...options, product: "polo" });
}

/** Convenience wrapper: renders a hat front-panel embroidery variant. */
export function renderHatEmbroidery(options) {
  return renderEmbroideryVariant({ ...options, product: "hat" });
}

// ---------------------------------------------------------------- PNG 300 DPI pHYs chunk writer (pure JS)

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Inserts (or replaces) a PNG `pHYs` chunk specifying `dpi` pixels per inch (e.g. 300 DPI -> 11811 px/m)
 * right after `IHDR`. Works on both Node `Buffer` and browser `Uint8Array`.
 */
export function injectPngDpi(pngBytes, dpi = TEE_PRINT_DPI) {
  const src = pngBytes instanceof Uint8Array ? pngBytes : new Uint8Array(pngBytes);
  // PNG signature (8 bytes) + IHDR chunk (4 len + 4 type + 13 data + 4 crc = 25 bytes) => offset 33.
  if (src.length < 33 || src[0] !== 0x89 || src[1] !== 0x50 || src[2] !== 0x4e || src[3] !== 0x47) {
    throw new Error("injectPngDpi: invalid PNG byte stream");
  }

  const ppm = Math.round(dpi / 0.0254); // 300 DPI -> 11811 px/m
  const phys = new Uint8Array(4 + 4 + 9 + 4);
  const view = new DataView(phys.buffer);
  view.setUint32(0, 9, false); // chunk length
  phys.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  view.setUint32(8, ppm, false); // X pixels per meter
  view.setUint32(12, ppm, false); // Y pixels per meter
  phys[16] = 1; // unit specifier: meter
  view.setUint32(17, crc32(phys.subarray(4, 17)), false);

  // Strip any existing pHYs chunk before inserting the calibrated one right after IHDR.
  const chunks = [src.subarray(0, 33), phys];
  let pos = 33;
  while (pos + 12 <= src.length) {
    const dv = new DataView(src.buffer, src.byteOffset + pos, 8);
    const len = dv.getUint32(0, false);
    const chunkEnd = pos + 12 + len;
    const isPhys = src[pos + 4] === 0x70 && src[pos + 5] === 0x48 && src[pos + 6] === 0x59 && src[pos + 7] === 0x73;
    if (!isPhys) chunks.push(src.subarray(pos, chunkEnd));
    pos = chunkEnd;
  }

  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let outPos = 0;
  for (const c of chunks) {
    out.set(c, outPos);
    outPos += c.length;
  }
  return out;
}

// Embroidery-friendly vector variant generator for polos (left chest) and hats (front panel).
// Pure JS (runs identically in Node CLI and Storybook browser).
// Converts brand vector marks into flat 1–3 thread-colour digitizer SVGs and 2-page digitizer PDFs
// (Page 1: 1:1 hoop artwork; Page 2: spec sheet & Madeira/Isacord thread chart), enforcing minimum
// line/gap widths, physical dimensions, zero gradients/fades, and >= 3:1 garment contrast.
import { ICON, WORD, lockups as angleLockups } from "@angleos/brand";
import { defaultCardColourway } from "./brands.mjs";
import { contrast, isDarkHex, mixHex, normalizeHex } from "./color.mjs";
import { writeVectorPdf } from "./pdf.mjs";
import {
  EMBROIDERY_AREAS,
  EMBROIDERY_RULES,
  PT_PER_IN,
  PrintBrandRuleError,
  assertApprovedColourway,
  assertEmbroideryRules,
} from "./rules.mjs";
import {
  commandsToSvgPath,
  fmt,
  outlineText,
  parseSvgToVectorShapes,
  transformCommands,
} from "./svg-vector.mjs";
import {
  findBrandPaletteEntry,
  formatThreadListText,
  mapBrandPaletteToThreads,
  matchThreadColor,
  resolveThreadChart,
} from "./threads.mjs";

const esc = (s) => String(s).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]);

const PRINTFUL_BELLA_CANVAS_3001_SOURCE = "https://api.printful.com/products/71";

/** Sourced Bella+Canvas 3001 garment blank fabric catalog (Printful catalog product 71). */
export const GARMENT_BLANK_CATALOG = Object.freeze([
  Object.freeze({ id: "black", vendor: "bella-canvas-3001", code: "Black", name: "Black", hex: "#0C0C0C", source: PRINTFUL_BELLA_CANVAS_3001_SOURCE }),
  Object.freeze({ id: "white", vendor: "bella-canvas-3001", code: "White", name: "White", hex: "#FFFFFF", source: PRINTFUL_BELLA_CANVAS_3001_SOURCE }),
  Object.freeze({ id: "navy", vendor: "bella-canvas-3001", code: "Navy", name: "Navy", hex: "#212642", source: PRINTFUL_BELLA_CANVAS_3001_SOURCE }),
  Object.freeze({ id: "charcoal", vendor: "bella-canvas-3001", code: "Dark Grey", name: "Dark Grey", hex: "#2A2929", source: PRINTFUL_BELLA_CANVAS_3001_SOURCE }),
  Object.freeze({ id: "forest", vendor: "bella-canvas-3001", code: "Forest", name: "Forest", hex: "#223E25", source: PRINTFUL_BELLA_CANVAS_3001_SOURCE }),
  Object.freeze({ id: "cream", vendor: "bella-canvas-3001", code: "Vintage White", name: "Vintage White", hex: "#FCF4E8", source: PRINTFUL_BELLA_CANVAS_3001_SOURCE }),
]);

/** Garment blank colour presets used when pairing a mono colourway with a neutral garment. */
export const GARMENT_BLANKS = Object.freeze(
  Object.fromEntries(GARMENT_BLANK_CATALOG.map((row) => [row.id, row.hex])),
);

/**
 * Lists the approved apparel colourways for a brand: flagship solid-ground colourways first,
 * followed by approved mono colourways (useful for 1-thread standard embroidery on dark/light blanks).
 */
export function approvedApparelColourways(brand) {
  const solid = [];
  const mono = [];
  for (const [k, cw] of Object.entries(brand?.colourways ?? {})) {
    if (cw.groundHex) {
      if (contrast(cw.markHex, cw.groundHex) >= 3 && contrast(cw.wordHex, cw.groundHex) >= 3) {
        solid.push(k);
      }
    } else {
      mono.push(k);
    }
  }
  if (brand?.slug === "angle") {
    const preferred = ["night", "paper", "castleton", "jet"].filter((k) => solid.includes(k));
    const rest = solid.filter((k) => !preferred.includes(k));
    const monoOrdered = ["mono-white", "mono-night", "mono-silver"].filter((k) => mono.includes(k));
    return [...preferred, ...rest, ...monoOrdered];
  }
  if (brand?.slug === "angle-games") {
    const preferred = ["dusk", "cream", "fern"].filter((k) => solid.includes(k));
    const rest = solid.filter((k) => !preferred.includes(k));
    return [...preferred, ...rest, ...mono];
  }
  return [...solid, ...mono];
}

/** Resolves the garment fabric hex for `colourway`, supporting both solid-ground and mono colourways. */
export function resolveGarmentHex(brand, colourwayName, garmentHexOverride) {
  const cw = assertApprovedColourway(brand, colourwayName, { requireGround: false });
  if (garmentHexOverride !== undefined) {
    const lower = String(garmentHexOverride).trim().toLowerCase();
    if (Object.hasOwn(GARMENT_BLANKS, lower)) return GARMENT_BLANKS[lower];
    return normalizeHex(garmentHexOverride);
  }
  if (cw.groundHex) return normalizeHex(cw.groundHex);
  // Mono colourway on a default contrasting garment blank (light thread -> obsidian black; dark thread -> crisp white).
  return isDarkHex(normalizeHex(cw.markHex)) ? GARMENT_BLANKS.white : GARMENT_BLANKS.black;
}

/** Resolves which lockups a brand actually supports cleanly for apparel. */
export function availableApparelLockups(brand) {
  if (brand?.slug === "angle") return ["horizontal", "vertical", "icon"];
  if (brand?.slug === "angle-games") return ["horizontal", "vertical", "icon"];
  const list = ["horizontal"];
  if (brand?.logos?.vertical) list.push("vertical");
  if (brand?.logos?.icon) list.push("icon");
  return list;
}

/** Fetches the brand's logo SVG for `(lockup, colourway)`, handling client brands whose icon SVG may have a fixed fill. */
export function resolveBrandLogoSvg(brand, { lockup = "horizontal", colourway }) {
  const cw = assertApprovedColourway(brand, colourway, { requireGround: false });
  // Client manifests (such as Saltmarsh) define one `logos.icon` SVG file coloured for their default light colourway
  // rather than per-colourway icon files. Recolour that icon mark to the approved colourway's `markHex`.
  if (lockup === "icon" && brand.slug !== "angle" && brand.slug !== "angle-games" && brand.logos?.icon?.svg && cw?.markHex) {
    const targetHex = normalizeHex(cw.markHex);
    return brand.logos.icon.svg.replace(
      /\b(fill|stroke)\s*=\s*["']\s*(#[0-9a-f]{3}|#[0-9a-f]{6})\s*["']/gi,
      (_, attr) => `${attr}="${targetHex}"`,
    );
  }
  return brand.logoSvg({ lockup, colourway });
}

/** Serializes flat embroidery ops into a clean digitizer SVG (zero gradients, zero opacity fades, zero <text>). */
function embroideryOpsToSvg(ops, { hoopW, hoopH, title, threadComment }) {
  const body = [];
  for (const op of ops) {
    const fill = op.fill && op.fill !== "none" ? op.fill : "none";
    const stroke = op.stroke && op.stroke !== "none" ? op.stroke : "none";
    const sw = stroke !== "none" ? ` stroke-width="${fmt(op.strokeWidth)}"` : "";
    const cap = stroke !== "none" && op.strokeLinecap ? ` stroke-linecap="${op.strokeLinecap}"` : "";
    const join = stroke !== "none" && op.strokeLinejoin ? ` stroke-linejoin="${op.strokeLinejoin}"` : "";
    if (op.type === "path") {
      body.push(`<path d="${commandsToSvgPath(op.commands)}" fill="${fill}" stroke="${stroke}"${sw}${cap}${join}/>`);
    } else if (op.type === "rect") {
      body.push(
        `<rect x="${fmt(op.x)}" y="${fmt(op.y)}" width="${fmt(op.w)}" height="${fmt(op.h)}" fill="${fill}" stroke="${stroke}"${sw}/>`,
      );
    }
  }
  const wIn = (hoopW / PT_PER_IN).toFixed(2);
  const hIn = (hoopH / PT_PER_IN).toFixed(2);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${wIn}in" height="${hIn}in" viewBox="0 0 ${fmt(hoopW)} ${fmt(hoopH)}" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>` +
    (threadComment ? `<!-- ${threadComment.replaceAll("--", "- -")} -->` : "") +
    body.join("") +
    `</svg>\n`
  );
}

/** Builds Page 2 of the digitizer PDF: specification header, artwork preview, and colour-swatch thread table. */
function buildDigitizerSpecPage({
  brandName,
  productLabel,
  placementLabel,
  colourway,
  garmentHex,
  artworkWidthIn,
  artworkHeightIn,
  hoopWidthIn,
  hoopHeightIn,
  chartLabel,
  threads,
  artworkOps,
  hoopW,
  hoopH,
  fonts,
}) {
  const pageW = 540; // 7.5 in
  const pageH = 396; // 5.5 in
  const margin = 28;
  const ops = [];
  const bg = "#FFFFFF";
  const ink = "#111614";
  const muted = "#4E5B55";
  const rule = "#D7DED9";

  ops.push({ type: "rect", x: 0, y: 0, w: pageW, h: pageH, fill: bg });

  const textOp = (font, str, x, y, fontSize, fill, { trackingEm = 0, align = "left" } = {}) => {
    const out = outlineText(font, str, { x, y, fontSize, trackingEm, align, kerning: true });
    if (out.commands.length > 0) ops.push({ type: "path", commands: out.commands, fill });
    return out;
  };

  // Header
  textOp(fonts.display, `${brandName.toUpperCase()} — EMBROIDERY SPEC`, margin, margin + 14, 12, ink, {
    trackingEm: 0.05,
  });
  textOp(
    fonts.sans,
    `${productLabel} · ${placementLabel} · Colourway: ${colourway} · ${chartLabel}`,
    margin,
    margin + 30,
    8.5,
    muted,
  );
  ops.push({ type: "line", x1: margin, y1: margin + 40, x2: pageW - margin, y2: margin + 40, stroke: rule, strokeWidth: 0.75 });

  // Left preview box showing the embroidery artwork on the garment fabric colour
  const previewX = margin;
  const previewY = margin + 54;
  const previewW = 196;
  const previewH = 148;
  ops.push({ type: "rect", x: previewX, y: previewY, w: previewW, h: previewH, fill: garmentHex });
  ops.push({ type: "rect", x: previewX, y: previewY, w: previewW, h: previewH, fill: "none", stroke: rule, strokeWidth: 0.75 });

  // Scale hoop artwork into the preview box with padding
  const pad = 16;
  const fitScale = Math.min((previewW - 2 * pad) / hoopW, (previewH - 2 * pad) / hoopH);
  const dx = previewX + (previewW - hoopW * fitScale) / 2;
  const dy = previewY + (previewH - hoopH * fitScale) / 2;
  const previewMatrix = [fitScale, 0, 0, fitScale, dx, dy];
  for (const a of artworkOps) {
    if (a.type === "path") {
      ops.push({
        type: "path",
        commands: transformCommands(a.commands, previewMatrix),
        fill: a.fill,
        stroke: a.stroke,
        strokeWidth: (a.strokeWidth ?? 0) * fitScale,
        strokeLinecap: a.strokeLinecap,
        strokeLinejoin: a.strokeLinejoin,
      });
    }
  }
  textOp(fonts.mono, `GARMENT ${garmentHex}`, previewX, previewY + previewH + 13, 7, muted, { trackingEm: 0.04 });

  // Right spec metrics block
  const specX = previewX + previewW + 22;
  let sy = previewY + 12;
  const mm = (inches) => (inches * 25.4).toFixed(1);
  const rows = [
    ["ARTWORK SIZE", `${artworkWidthIn.toFixed(2)} x ${artworkHeightIn.toFixed(2)} in (${mm(artworkWidthIn)} x ${mm(artworkHeightIn)} mm)`],
    ["HOOP AREA", `${hoopWidthIn.toFixed(2)} x ${hoopHeightIn.toFixed(2)} in (${mm(hoopWidthIn)} x ${mm(hoopHeightIn)} mm)`],
    ["THREAD COUNT", `${threads.length} flat ${threads.length === 1 ? "colour" : "colours"} (max 3, zero gradients)`],
    ["MIN STITCH", `0.05 in (1.27 mm) line / 0.04 in (1.0 mm) gap`],
    ["THREAD CHART", chartLabel],
    ["OUTPUT SCOPE", "Vector SVG/PDF for digitizer (no DST/PES)"],
  ];
  for (const [k, v] of rows) {
    textOp(fonts.mono, k, specX, sy, 6.8, muted, { trackingEm: 0.06 });
    textOp(fonts.sans, v, specX, sy + 11, 8.2, ink);
    sy += 26;
  }

  // Thread list swatch table
  const tableY = previewY + previewH + 34;
  ops.push({ type: "line", x1: margin, y1: tableY - 10, x2: pageW - margin, y2: tableY - 10, stroke: rule, strokeWidth: 0.75 });
  textOp(fonts.mono, "THREAD SEQUENCE", margin, tableY + 4, 7.5, ink, { trackingEm: 0.08 });

  let rowY = tableY + 24;
  threads.forEach((t, idx) => {
    const swSize = 14;
    ops.push({ type: "rect", x: margin, y: rowY - 11, w: swSize, h: swSize, fill: t.threadHex });
    ops.push({
      type: "rect",
      x: margin,
      y: rowY - 11,
      w: swSize,
      h: swSize,
      fill: "none",
      stroke: mixHex(t.threadHex, ink, 0.25),
      strokeWidth: 0.5,
    });
    const codeLabel = `${idx + 1}. ${t.chart.toUpperCase()} ${t.code} — ${t.name}`;
    const srcLabel = t.paletteName ? `${t.paletteName} (${t.sourceHex})` : t.sourceHex;
    const tag = t.chart === "madeira" ? (t.printfulStandard ? "Printful-15" : "Spot / Coloreel") : "Commercial";
    textOp(fonts.sans, codeLabel, margin + 22, rowY, 8.5, ink);
    textOp(fonts.mono, `${srcLabel}  ->  ${t.threadHex}  (dE ${t.deltaE})  [${tag}]`, margin + 190, rowY, 7.2, muted);
    rowY += 22;
  });

  // Footer note
  textOp(
    fonts.sans,
    "Page 1 holds 1:1 physical-scale flat artwork for digitizer import. All typography is outlined.",
    margin,
    pageH - 18,
    7.2,
    muted,
  );

  const box = { x: 0, y: 0, w: pageW, h: pageH };
  return {
    ops,
    mediaW: pageW,
    mediaH: pageH,
    bleedBox: box,
    trimBox: box,
    artBox: box,
    cropMarks: false,
  };
}

/**
 * Generates an embroidery-friendly vector variant (flat 1–3 thread colours, zero gradients,
 * minimum line/gap widths enforced) for a polo left chest or hat front panel.
 */
export function renderEmbroideryVariant({
  brand,
  product = "polo",
  colourway: requestedColourway,
  lockup = "horizontal",
  threadChart = "madeira",
  printfulOnly = false,
  garmentHex: garmentHexOverride,
  widthIn,
  fonts,
  overrides = {},
}) {
  const area = Object.hasOwn(EMBROIDERY_AREAS, product) ? EMBROIDERY_AREAS[product] : undefined;
  if (!area) {
    throw new Error(`Unsupported embroidery product ${JSON.stringify(product)} (use "polo" or "hat")`);
  }

  const colourway = requestedColourway ?? defaultCardColourway(brand);
  const garmentHex = resolveGarmentHex(brand, colourway, garmentHexOverride);
  const chartSpec = resolveThreadChart(threadChart);

  const rawLogoSvg = overrides.svg ?? resolveBrandLogoSvg(brand, { lockup, colourway });
  const parsed = parseSvgToVectorShapes(rawLogoSvg, { fallbackFont: fonts?.display });
  if (parsed.shapes.length === 0) {
    throw new PrintBrandRuleError("EMBROIDERY_NO_COLORS", `${brand.name}: logo SVG contains no vector shapes`);
  }

  const aspect = parsed.viewBox.w / parsed.viewBox.h;
  const defaultWIn = Object.hasOwn(area.defaultWidthIn, lockup)
    ? area.defaultWidthIn[lockup]
    : area.defaultWidthIn.horizontal;
  let targetWIn = typeof widthIn === "number" ? widthIn : defaultWIn;
  let targetHIn = targetWIn / aspect;

  // When using the automatic default width (no explicit widthIn override), clamp height inside the hoop area
  // (e.g. a square icon on a 2.25 in tall hat front panel).
  if (typeof widthIn !== "number" && targetHIn > area.hoopHeightIn - 0.25) {
    targetHIn = area.hoopHeightIn - 0.25;
    targetWIn = targetHIn * aspect;
  }

  const artworkW = targetWIn * PT_PER_IN;
  const artworkH = targetHIn * PT_PER_IN;
  const hoopW = area.hoopWidthPt;
  const hoopH = area.hoopHeightPt;
  const ox = (hoopW - artworkW) / 2;
  const oy = (hoopH - artworkH) / 2;
  const scale = artworkW / parsed.viewBox.w;
  const matrix = [scale, 0, 0, scale, ox - parsed.viewBox.x * scale, oy - parsed.viewBox.y * scale];

  // Convert parsed shapes into flat, 100%-opaque embroidery vector ops.
  // For non-trademark stroked client shapes, auto-thicken hairline strokes up to embroidery satin floor
  // unless `overrides.preserveThinStrokes` is explicitly set (used by rule tests to verify rejection).
  const isAngleTrademark = brand.slug === "angle";
  const ops = [];
  const usedHexes = [];
  const seenHex = new Set();

  for (const s of parsed.shapes) {
    const rawFill = s.fill && s.fill !== "none" ? s.fill : "none";
    const rawStroke = s.stroke && s.stroke !== "none" ? s.stroke : "none";
    if (rawFill === "none" && rawStroke === "none") continue;

    const fill = rawFill !== "none" && !/url\(/i.test(rawFill) ? normalizeHex(rawFill) : rawFill;
    let stroke = rawStroke !== "none" && !/url\(/i.test(rawStroke) ? normalizeHex(rawStroke) : rawStroke;
    let strokeWidth = s.strokeWidth * scale;

    // If a filled shape carries a thin matching-colour tip-rounding stroke (e.g. Angle Games' twinkle star),
    // drop the redundant decorative stroke rather than expanding it into a bloated 3.78 pt outline.
    if (fill !== "none" && stroke === fill && !overrides.preserveThinStrokes) {
      stroke = "none";
      strokeWidth = 0;
    } else if (
      fill === "none" &&
      stroke !== "none" &&
      !isAngleTrademark &&
      !overrides.preserveThinStrokes &&
      strokeWidth < EMBROIDERY_RULES.minLineWidthPt
    ) {
      strokeWidth = +(EMBROIDERY_RULES.minLineWidthPt * 1.05).toFixed(4);
    }

    const op = {
      type: "path",
      commands: transformCommands(s.commands, matrix),
      fill,
      stroke,
      strokeWidth,
      strokeLinecap: stroke !== "none" ? "round" : s.strokeLinecap,
      strokeLinejoin: stroke !== "none" ? "round" : s.strokeLinejoin,
      opacity: overrides.preserveOpacity ? s.opacity : 1,
    };
    ops.push(op);

    for (const c of [fill, stroke]) {
      if (c && c !== "none" && !/url\(/i.test(c) && !seenHex.has(c)) {
        seenHex.add(c);
        usedHexes.push(c);
      }
    }
  }

  // Exact geometric feature width / gap checks for Angle trademarks (never redrawing the marks).
  let minStrokePt = overrides.minStrokePt;
  let minGapPt = overrides.minGapPt;
  if (isAngleTrademark && minStrokePt === undefined && (lockup === "horizontal" || lockup === "vertical" || lockup === "wordmark")) {
    // Letter L / E stem width in mark units is 1.4883 (measured from packages/brand/lib/marks.js).
    const lDef = angleLockups[lockup];
    minStrokePt = (1.4883 / lDef.w) * artworkW;
  }
  if (isAngleTrademark && minGapPt === undefined && lockup === "horizontal") {
    // Gap between ICON right edge and WORD left edge in horizontal lockup.
    const lDef = angleLockups.horizontal;
    const iconWordGapUnits = WORD.x - (ICON.x + ICON.w);
    minGapPt = (iconWordGapUnits / lDef.w) * artworkW;
  }

  const threads = usedHexes.map((hex) => {
    const entry = findBrandPaletteEntry(brand, hex);
    return matchThreadColor(hex, {
      chart: chartSpec.id,
      printfulOnly,
      token: entry?.token,
      name: entry?.name,
    });
  });

  const threadSummary = threads.map((t) => `${t.chart.toUpperCase()} ${t.code} ${t.name} (${t.threadHex})`).join(" | ");
  const svg =
    overrides.rawOutputSvg ??
    embroideryOpsToSvg(ops, {
      hoopW,
      hoopH,
      title: `${brand.name} ${area.label.toLowerCase()} embroidery — ${colourway}`,
      threadComment: `Threads (${chartSpec.label}): ${threadSummary}`,
    });

  // Validate every embroidery rule before emitting digitizer files!
  assertEmbroideryRules(brand, {
    product,
    lockup,
    artworkWidthPt: artworkW,
    artworkHeightPt: artworkH,
    svg,
    ops,
    garmentHex,
    minStrokePt,
    minGapPt,
  });

  const paletteThreads = mapBrandPaletteToThreads(brand, { chart: chartSpec.id, printfulOnly });
  const artworkWidthIn = +(artworkW / PT_PER_IN).toFixed(3);
  const artworkHeightIn = +(artworkH / PT_PER_IN).toFixed(3);

  const threadListText = formatThreadListText({
    brandName: brand.name,
    productLabel: area.label,
    placementLabel: area.placementLabel,
    colourway,
    garmentHex,
    artworkWidthIn,
    artworkHeightIn,
    hoopWidthIn: area.hoopWidthIn,
    hoopHeightIn: area.hoopHeightIn,
    chartLabel: chartSpec.label,
    threads,
    paletteThreads,
  });

  const threadListJson = JSON.stringify(
    {
      brand: brand.slug,
      brandName: brand.name,
      product,
      placement: area.placement,
      lockup,
      colourway,
      garmentHex,
      artworkIn: { width: artworkWidthIn, height: artworkHeightIn },
      hoopIn: { width: area.hoopWidthIn, height: area.hoopHeightIn },
      threadChart: chartSpec.id,
      threadChartLabel: chartSpec.label,
      rules: {
        maxColors: EMBROIDERY_RULES.maxColors,
        minLineWidthIn: EMBROIDERY_RULES.minLineWidthIn,
        minGapWidthIn: EMBROIDERY_RULES.minGapWidthIn,
        gradientsAllowed: false,
        stitchFilesIncluded: false,
      },
      threads,
      paletteThreads,
    },
    null,
    2,
  );

  // Page 1: 1:1 physical-scale flat embroidery artwork; Page 2: spec & thread swatch sheet
  const hoopBox = { x: 0, y: 0, w: hoopW, h: hoopH };
  const pages = [
    {
      ops,
      mediaW: hoopW,
      mediaH: hoopH,
      bleedBox: hoopBox,
      trimBox: hoopBox,
      artBox: hoopBox,
      cropMarks: false,
    },
  ];
  if (fonts?.display && fonts?.sans && fonts?.mono) {
    pages.push(
      buildDigitizerSpecPage({
        brandName: brand.name,
        productLabel: area.label,
        placementLabel: area.placementLabel,
        colourway,
        garmentHex,
        artworkWidthIn,
        artworkHeightIn,
        hoopWidthIn: area.hoopWidthIn,
        hoopHeightIn: area.hoopHeightIn,
        chartLabel: chartSpec.label,
        threads,
        artworkOps: ops,
        hoopW,
        hoopH,
        fonts,
      }),
    );
  }

  const pdf = writeVectorPdf({
    title: `${brand.name} ${area.label} Embroidery (${area.placementLabel})`,
    author: brand.name,
    mediaW: hoopW,
    mediaH: hoopH,
    bleedBox: hoopBox,
    trimBox: hoopBox,
    artBox: hoopBox,
    colorMode: "rgb",
    cropMarks: false,
    pages,
  });

  const filenameBase = `${brand.slug}-${product}-${area.placement}-${colourway}-${lockup}`;

  return {
    svg,
    pdf,
    threads,
    paletteThreads,
    threadListText,
    threadListJson,
    ops,
    meta: {
      brand: brand.slug,
      brandName: brand.name,
      product,
      productLabel: area.label,
      placement: area.placement,
      placementLabel: area.placementLabel,
      lockup,
      colourway,
      garmentHex,
      threadChart: chartSpec.id,
      threadChartLabel: chartSpec.label,
      colorCount: threads.length,
      artworkIn: { width: artworkWidthIn, height: artworkHeightIn },
      artworkPt: { w: artworkW, h: artworkH },
      hoopIn: { width: area.hoopWidthIn, height: area.hoopHeightIn },
      hoopPt: { w: hoopW, h: hoopH },
      filenameBase,
    },
  };
}

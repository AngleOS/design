// Die-cut sticker layout and unified vector renderer (PDF with CutContour spot/layer + CutContour SVG +
// trimmed die-cut SVG for 300 DPI PNG and sticker-sheet mockup + press-proof SVG).
// Pure JS (runs identically in Node CLI and Storybook browser) for Angle, Angle Games, and any
// @angleos/brand/manifest client brand.
import { defaultCardColourway, resolveCardColors } from "./brands.mjs";
import { contrast, mixHex, normalizeHex } from "./color.mjs";
import {
  chamferedRoundedRectCore,
  circleContourCommands,
  collectArtworkPoints,
  convexHull,
  offsetConvexPolygon,
  pointsBbox,
  roundedRectCore,
} from "./contour.mjs";
import { writeVectorPdf } from "./pdf.mjs";
import { assertApprovedColourway, assertStickerBrandRules, minLogoWidthPt, requiredClearSpacePt } from "./rules.mjs";
import {
  commandsToSvgPath,
  fmt,
  measureTextWidth,
  outlineText,
  parseSvgToVectorShapes,
  transformCommands,
} from "./svg-vector.mjs";

/** Supported die-cut sticker shapes. */
export const STICKER_SHAPES = Object.freeze(["icon", "horizontal", "badge", "motif"]);

export const STICKER_SHAPE_SPECS = Object.freeze({
  icon: Object.freeze({ id: "icon", label: "Icon", description: "Contoured die-cut around the brand icon" }),
  horizontal: Object.freeze({ id: "horizontal", label: "Horizontal lockup", description: "Contoured die-cut around the horizontal lockup" }),
  badge: Object.freeze({ id: "badge", label: "Circle badge", description: "3 × 3 in circular die-cut badge" }),
  motif: Object.freeze({ id: "motif", label: "Motif", description: "3.5 × 2.25 in die-cut featuring the brand motif" }),
});

/** Standard vinyl sticker press geometry (1 in = 72 pt). */
export const STICKER_BLEED_PT = 0.125 * 72; // 9 pt (3.175 mm) bleed outside CutContour
export const STICKER_MEDIA_GUTTER_PT = 12; // 12 pt margin outside bleed
export const STICKER_SAFE_MARGIN_PT = 6; // minimum clearance from non-logo foreground art to CutContour
export const STICKER_DPI = 300;

/** Industry-standard vendor cut-contour spot colour and hairline stroke (Roland / Summa / Mimaki / Sticker Mule). */
export const CUT_CONTOUR_SPOT_NAME = "CutContour";
export const CUT_CONTOUR_HEX = "#EC008C"; // 100% Magenta (C0 M100 Y0 K0)
export const CUT_CONTOUR_CMYK = Object.freeze([0, 1, 0, 0]);
export const CUT_CONTOUR_STROKE_PT = 0.25;

const esc = (s) => String(s).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]);
const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const stripScheme = (url) => clean(url).replace(/^https?:\/\//i, "").replace(/\/+$/, "");

/** Resolves a sticker shape name (`icon`, `horizontal`, `badge`, `motif`). */
export function resolveStickerShape(shape = "icon") {
  const key = String(shape).trim().toLowerCase();
  if (key === "icon" || key === "mark") return STICKER_SHAPE_SPECS.icon;
  if (key === "horizontal" || key === "lockup") return STICKER_SHAPE_SPECS.horizontal;
  if (key === "badge" || key === "circle") return STICKER_SHAPE_SPECS.badge;
  if (key === "motif") return STICKER_SHAPE_SPECS.motif;
  throw new Error(`Unsupported sticker shape ${JSON.stringify(shape)} (use: ${STICKER_SHAPES.join(", ")})`);
}

/** Selects a loaded opentype.js font for a role (`display`, `sans`, `mono`). */
function pickFont(fonts, role) {
  const f = fonts?.[role] ?? fonts?.sans ?? fonts?.display ?? fonts?.mono;
  if (!f || typeof f.charToGlyph !== "function") {
    throw new Error(`Missing loaded opentype.js font for role "${role}"`);
  }
  return f;
}

/**
 * Resolves the SVG for `(brand, lockup, colourway)` across Angle, Angle Games, and any client brand manifest.
 * Client manifests from `createBrand()` often ship a single `logos.icon` SVG coloured for their default light ground;
 * when rendered in another approved colourway (such as `dark`), this adapts the client icon's ink to that colourway's
 * own approved `markHex` without ever modifying Angle or Angle Games trademarks.
 */
function resolveBrandLogo(brand, requestedLockup, colourway) {
  const isNative = brand.slug === "angle" || brand.slug === "angle-games";
  const cw = brand.colourways[colourway];

  const tryLockup = (lockup) => {
    try {
      const svg = brand.logoSvg({ lockup, colourway });
      return { lockup, svg, adapted: false };
    } catch {
      if (!isNative && lockup === "icon" && brand.logos?.icon?.svg) {
        return { lockup: "icon", svg: brand.logos.icon.svg, adapted: true };
      }
      return null;
    }
  };

  let resolved = tryLockup(requestedLockup);
  if (!resolved && requestedLockup === "vertical") {
    resolved = tryLockup("horizontal");
  }
  if (!resolved && requestedLockup === "icon") {
    resolved = tryLockup("horizontal");
  }
  if (!resolved) {
    throw new Error(`${brand.name}: could not resolve logo lockup ${JSON.stringify(requestedLockup)} in colourway ${JSON.stringify(colourway)}`);
  }

  return { ...resolved, targetMarkHex: cw?.markHex ? normalizeHex(cw.markHex) : null, groundHex: cw?.groundHex ? normalizeHex(cw.groundHex) : null };
}

/** Places parsed SVG logo shapes into `(x, y, width)`, preserving aspect ratio and adapting client icon ink when needed. */
function placeLogoShapes(resolvedLogo, { x, y, width, fallbackFont, isNative }) {
  const parsed = parseSvgToVectorShapes(resolvedLogo.svg, { fallbackFont });
  const scale = width / parsed.viewBox.w;
  const height = parsed.viewBox.h * scale;
  const matrix = [scale, 0, 0, scale, x - parsed.viewBox.x * scale, y - parsed.viewBox.y * scale];

  const adaptColor = (rawColor) => {
    if (!rawColor || rawColor === "none") return "none";
    const norm = normalizeHex(rawColor);
    if (!isNative && resolvedLogo.lockup === "icon" && resolvedLogo.targetMarkHex && resolvedLogo.groundHex) {
      if (resolvedLogo.adapted || contrast(norm, resolvedLogo.groundHex) < 3.0) {
        return resolvedLogo.targetMarkHex;
      }
    }
    return norm;
  };

  const ops = parsed.shapes.map((s) => ({
    type: "path",
    commands: transformCommands(s.commands, matrix),
    fill: adaptColor(s.fill),
    stroke: adaptColor(s.stroke),
    strokeWidth: s.strokeWidth * scale,
    strokeLinecap: s.strokeLinecap,
    strokeLinejoin: s.strokeLinejoin,
  }));
  return { ops, box: { x, y, w: width, h: height }, viewBox: parsed.viewBox };
}

/** Translates a single VectorOp by `(dx, dy)`. */
function shiftOp(op, dx, dy) {
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return op;
  const m = [1, 0, 0, 1, dx, dy];
  const next = { ...op };
  if (op.type === "rect") {
    next.x = op.x + dx;
    next.y = op.y + dy;
  } else if (op.type === "line") {
    next.x1 = op.x1 + dx;
    next.y1 = op.y1 + dy;
    next.x2 = op.x2 + dx;
    next.y2 = op.y2 + dy;
  } else if (op.type === "path" && op.commands) {
    next.commands = transformCommands(op.commands, m);
  }
  if (op.clip) {
    next.clip = { x: op.clip.x + dx, y: op.clip.y + dy, w: op.clip.w, h: op.clip.h };
  }
  if (op.clipCommands) {
    next.clipCommands = transformCommands(op.clipCommands, m);
  }
  return next;
}

/** Shifts a bounding box by `(dx, dy)`. */
function shiftBox(b, dx, dy) {
  return { ...b, x: b.x + dx, y: b.y + dy };
}

/** Subtle architectural drafting grid (pre-blended opaque for RIP-safe PDFs). */
function buildDraftingGrid({ bounds, originX, originY, ground, gridLine, gridOpacity, pitch = 14, clipCommands }) {
  const blended = mixHex(ground, gridLine, gridOpacity);
  const ops = [];
  const xStart = originX + Math.floor((bounds.x - originX) / pitch) * pitch;
  const yStart = originY + Math.floor((bounds.y - originY) / pitch) * pitch;

  for (let x = xStart; x <= bounds.x + bounds.w + 0.1; x += pitch) {
    ops.push({
      type: "line",
      x1: x,
      y1: bounds.y,
      x2: x,
      y2: bounds.y + bounds.h,
      stroke: blended,
      strokeWidth: 0.28,
      ...(clipCommands ? { clipCommands } : {}),
    });
  }
  for (let y = yStart; y <= bounds.y + bounds.h + 0.1; y += pitch) {
    ops.push({
      type: "line",
      x1: bounds.x,
      y1: y,
      x2: bounds.x + bounds.w,
      y2: y,
      stroke: blended,
      strokeWidth: 0.28,
      ...(clipCommands ? { clipCommands } : {}),
    });
  }
  return ops;
}

/** Angle's 45-degree rising-into-horizontal line motif (brand.js pp. 1, 20-22), pre-blended RIP-safe vector strokes. */
function buildAngleMotifOps({ bounds, ground, color, peak = 0.72, diagonals = 5, horizontals = 6, sizeFactor = 1.02, weight = 0.95 }) {
  const W = bounds.w;
  const H = bounds.h;
  const ox = bounds.x;
  const oy = bounds.y;
  const size = H * sizeFactor;
  const x0 = W - size * 0.78;
  const stroke = 0.018 * size * weight;
  const pitch = 0.098 * size;
  const hPitch = 0.078 * size;
  const steps = 28;
  const ops = [];

  const fadedLine = (x1, y1, x2, y2, gx1, gy1, gx2, gy2) => {
    const gdx = gx2 - gx1;
    const gdy = gy2 - gy1;
    const gLen2 = gdx * gdx + gdy * gdy || 1;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      const sx1 = x1 + (x2 - x1) * t0;
      const sy1 = y1 + (y2 - y1) * t0;
      const sx2 = x1 + (x2 - x1) * t1;
      const sy2 = y1 + (y2 - y1) * t1;
      const mx = (sx1 + sx2) / 2;
      const my = (sy1 + sy2) / 2;
      const proj = Math.min(1, Math.max(0, ((mx - gx1) * gdx + (my - gy1) * gdy) / gLen2));
      const alpha = peak * (1 - proj);
      if (alpha < 0.015) continue;
      ops.push({
        type: "line",
        x1: ox + sx1,
        y1: oy + sy1,
        x2: ox + sx2,
        y2: oy + sy2,
        stroke: mixHex(ground, color, alpha),
        strokeWidth: stroke,
        strokeLinecap: "butt",
      });
    }
  };

  for (let i = 0; i < diagonals; i++) {
    const x = x0 + i * pitch;
    const len = H + stroke;
    fadedLine(x - stroke, H + stroke, x + len, H - len - stroke, x, H, x + size, H - size);
  }
  const last = x0 + (diagonals - 1) * pitch;
  for (let k = 0; k < horizontals; k++) {
    const y = H - hPitch * (k + 0.5);
    const xs = last + (H - y) + pitch * 0.9;
    if (xs >= W - stroke * 4) continue;
    fadedLine(xs, y, W + stroke, y, W, y, xs, y);
  }
  return ops;
}

/** Places a custom SVG motif (Angle Games petals or client brand motifSvg) pre-blended into the sticker ground. */
function buildCustomMotifOps({ svg, bounds, ground, fallbackColor, peak = 0.34 }) {
  const parsed = parseSvgToVectorShapes(svg);
  const scale = bounds.h / parsed.viewBox.h;
  const w = parsed.viewBox.w * scale;
  const x = bounds.x + bounds.w - w;
  const y = bounds.y;
  const matrix = [scale, 0, 0, scale, x - parsed.viewBox.x * scale, y - parsed.viewBox.y * scale];
  const ops = [];
  for (const s of parsed.shapes) {
    const alpha = Math.min(1, Math.max(0, (s.opacity ?? 1) * peak));
    const fill = s.fill && s.fill !== "none" ? mixHex(ground, normalizeHex(s.fill), alpha) : "none";
    const stroke = s.stroke && s.stroke !== "none" ? mixHex(ground, normalizeHex(s.stroke), alpha) : "none";
    if (fill === "none" && stroke === "none" && fallbackColor) {
      ops.push({
        type: "path",
        commands: transformCommands(s.commands, matrix),
        fill: mixHex(ground, fallbackColor, alpha),
        stroke: "none",
      });
    } else {
      ops.push({
        type: "path",
        commands: transformCommands(s.commands, matrix),
        fill,
        stroke,
        strokeWidth: s.strokeWidth * scale,
        strokeLinecap: s.strokeLinecap,
        strokeLinejoin: s.strokeLinejoin,
      });
    }
  }
  return ops;
}

/**
 * Refined brand-native parallel contour wave motif for client brands that provide no custom `motifSvg`
 * (strictly derived from that brand's own `ground` and `accentColor` — zero Angle colours or motifs).
 */
function buildClientContourMotifOps({ bounds, ground, accentColor, dark }) {
  const ops = [];
  const count = 6;
  const x0 = bounds.x + bounds.w * 0.42;
  const x1 = bounds.x + bounds.w + 8;
  const dx = x1 - x0;

  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const alpha = (dark ? 0.46 : 0.3) * (1 - t * 0.58);
    const shiftY = i * 13.5;
    const yStart = bounds.y + bounds.h + 14 - shiftY;
    const yEnd = bounds.y + bounds.h * 0.62 - shiftY;
    const commands = [
      { type: "M", x: x0, y: yStart },
      {
        type: "C",
        x1: x0 + dx * 0.32,
        y1: yStart - 10,
        x2: x0 + dx * 0.65,
        y2: yEnd + 16,
        x: x1,
        y: yEnd,
      },
    ];
    ops.push({
      type: "path",
      commands,
      fill: "none",
      stroke: mixHex(ground, accentColor, alpha),
      strokeWidth: 2.1 - t * 0.75,
      strokeLinecap: "round",
    });
  }
  return ops;
}

/** Renders a list of VectorOps to SVG markup elements, accumulating any local clipPath `<defs>`. */
function serializeOps(ops, defs, clipCounter) {
  const parts = [];
  for (const op of ops) {
    const hasFill = op.fill && op.fill !== "none";
    const hasStroke = op.stroke && op.stroke !== "none" && (op.strokeWidth ?? 0) > 0;
    if (!hasFill && !hasStroke) continue;

    let clipAttr = "";
    if (op.clip) {
      const id = `c${++clipCounter.n}`;
      defs.push(`<clipPath id="${id}"><rect x="${fmt(op.clip.x)}" y="${fmt(op.clip.y)}" width="${fmt(op.clip.w)}" height="${fmt(op.clip.h)}"/></clipPath>`);
      clipAttr = ` clip-path="url(#${id})"`;
    } else if (op.clipCommands && op.clipCommands.length > 0) {
      const id = `c${++clipCounter.n}`;
      defs.push(`<clipPath id="${id}"><path d="${commandsToSvgPath(op.clipCommands)}"/></clipPath>`);
      clipAttr = ` clip-path="url(#${id})"`;
    }

    const attrs = [];
    attrs.push(`fill="${hasFill ? op.fill : "none"}"`);
    if (hasStroke) {
      attrs.push(`stroke="${op.stroke}"`, `stroke-width="${fmt(op.strokeWidth)}"`);
      if (op.strokeLinecap && op.strokeLinecap !== "butt") attrs.push(`stroke-linecap="${op.strokeLinecap}"`);
      if (op.strokeLinejoin && op.strokeLinejoin !== "miter") attrs.push(`stroke-linejoin="${op.strokeLinejoin}"`);
    }

    if (op.type === "rect") {
      parts.push(`<rect x="${fmt(op.x)}" y="${fmt(op.y)}" width="${fmt(op.w)}" height="${fmt(op.h)}" ${attrs.join(" ")}${clipAttr}/>`);
    } else if (op.type === "line") {
      parts.push(`<line x1="${fmt(op.x1)}" y1="${fmt(op.y1)}" x2="${fmt(op.x2)}" y2="${fmt(op.y2)}" ${attrs.join(" ")}${clipAttr}/>`);
    } else if (op.type === "path") {
      parts.push(`<path d="${commandsToSvgPath(op.commands)}" ${attrs.join(" ")}${clipAttr}/>`);
    }
  }
  return parts.join("");
}

/** Builds the production vector SVG with separate `Artwork` (Bleed + Foreground) and `CutContour` layers. */
function buildCutContourSvg({ viewBox, title, bleedOps, foregroundOps, bleedCommands, cutCommands }) {
  const defs = [];
  const clipCounter = { n: 0 };
  const bleedClipId = "clip-bleed";
  defs.push(`<clipPath id="${bleedClipId}"><path d="${commandsToSvgPath(bleedCommands)}"/></clipPath>`);

  const bleedMarkup = serializeOps(bleedOps, defs, clipCounter);
  const fgMarkup = serializeOps(foregroundOps, defs, clipCounter);
  const cutD = commandsToSvgPath(cutCommands);

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="${fmt(viewBox.x)} ${fmt(viewBox.y)} ${fmt(viewBox.w)} ${fmt(viewBox.h)}" width="${fmt(viewBox.w)}" height="${fmt(viewBox.h)}" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>` +
    `<defs>${defs.join("")}</defs>` +
    `<g id="Artwork" inkscape:groupmode="layer" inkscape:label="Artwork" clip-path="url(#${bleedClipId})">` +
    `<g id="Bleed" data-bleed="true">${bleedMarkup}</g>` +
    `<g id="Foreground" data-foreground="true">${fgMarkup}</g>` +
    `</g>` +
    `<g id="CutContour" inkscape:groupmode="layer" inkscape:label="${CUT_CONTOUR_SPOT_NAME}" data-spot-color="${CUT_CONTOUR_SPOT_NAME}">` +
    `<path id="cut-contour" data-cut-contour="true" d="${cutD}" fill="none" stroke="${CUT_CONTOUR_HEX}" stroke-width="${fmt(CUT_CONTOUR_STROKE_PT)}" stroke-linejoin="round"/>` +
    `</g>` +
    `</svg>\n`
  );
}

/** Builds the clean die-cut sticker SVG (clipped strictly to CutContour, transparent outside, zero cut-line stroke). */
function buildTrimmedStickerSvg({ cutBox, title, bleedOps, foregroundOps, cutCommands }) {
  const defs = [];
  const clipCounter = { n: 0 };
  const cutClipId = "clip-cut";
  defs.push(`<clipPath id="${cutClipId}"><path d="${commandsToSvgPath(cutCommands)}"/></clipPath>`);

  const bleedMarkup = serializeOps(bleedOps, defs, clipCounter);
  const fgMarkup = serializeOps(foregroundOps, defs, clipCounter);

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(cutBox.x)} ${fmt(cutBox.y)} ${fmt(cutBox.w)} ${fmt(cutBox.h)}" width="${fmt(cutBox.w)}" height="${fmt(cutBox.h)}" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>` +
    `<defs>${defs.join("")}</defs>` +
    `<g clip-path="url(#${cutClipId})">${bleedMarkup}${fgMarkup}</g>` +
    `</svg>\n`
  );
}

/** Builds an inspection proof SVG highlighting bleed boundary (dashed grey) and CutContour (bold magenta). */
function buildStickerProofSvg({ viewBox, title, bleedOps, foregroundOps, bleedCommands, cutCommands }) {
  const defs = [];
  const clipCounter = { n: 0 };
  const bleedClipId = "clip-proof-bleed";
  defs.push(`<clipPath id="${bleedClipId}"><path d="${commandsToSvgPath(bleedCommands)}"/></clipPath>`);

  const bleedMarkup = serializeOps(bleedOps, defs, clipCounter);
  const fgMarkup = serializeOps(foregroundOps, defs, clipCounter);
  const bleedD = commandsToSvgPath(bleedCommands);
  const cutD = commandsToSvgPath(cutCommands);

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(viewBox.x)} ${fmt(viewBox.y)} ${fmt(viewBox.w)} ${fmt(viewBox.h)}" width="${fmt(viewBox.w)}" height="${fmt(viewBox.h)}" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>` +
    `<defs>${defs.join("")}</defs>` +
    `<g clip-path="url(#${bleedClipId})">${bleedMarkup}${fgMarkup}</g>` +
    `<path d="${bleedD}" fill="none" stroke="#6E7874" stroke-width="0.6" stroke-dasharray="3 2.5"/>` +
    `<path data-cut-contour="true" d="${cutD}" fill="none" stroke="${CUT_CONTOUR_HEX}" stroke-width="1.05" stroke-linejoin="round"/>` +
    `</svg>\n`
  );
}

/**
 * Renders one die-cut sticker in one of four shapes (`icon`, `horizontal`, `badge`, `motif`) for any `PrintBrand`.
 * Enforces all brand rules (approved solid colourway, logoRules/contrast, MIN_WIDTH, clear space, and closed
 * CutContour strictly offset outside all foreground artwork).
 *
 * Returns:
 * - `pdf`: Uint8Array (vector PDF 1.5 with `/Separation /CutContour` spot colour, `Artwork` & `CutContour` layers, outlined fonts)
 * - `cutSvg`: production vector SVG with separate `Artwork` and `CutContour` layers
 * - `trimmedSvg`: clean die-cut SVG clipped to `CutContour` (transparent outside; source for 300 DPI PNG and sheet mockup)
 * - `proofSvg`: visual proof SVG showing bleed dashed boundary and bold magenta `CutContour`
 * - `cutContour`: path commands, SVG `d`, bounding box, measured minimum clearance in pt
 * - `meta`: physical dimensions, 300 DPI pixel size, colourway, shape, suggested filename base
 */
export function renderSticker({
  brand,
  shape: requestedShape = "icon",
  colourway: requestedColourway,
  colorMode = "cmyk",
  dpi = STICKER_DPI,
  fonts,
  layoutOverrides = {},
} = {}) {
  if (!brand || typeof brand.logoSvg !== "function") {
    throw new Error("renderSticker requires a PrintBrand object (from anglePrintBrand() or brand.toPrint())");
  }
  if (colorMode !== "cmyk" && colorMode !== "rgb") {
    throw new Error(`Unsupported colorMode ${JSON.stringify(colorMode)} (use "cmyk" or "rgb")`);
  }
  if (!Number.isFinite(dpi) || dpi < 72 || dpi > 1200) {
    throw new Error(`Unsupported dpi ${JSON.stringify(dpi)} (expected 72..1200)`);
  }

  const shapeSpec = resolveStickerShape(requestedShape);
  const colourway = requestedColourway ?? defaultCardColourway(brand);

  // Verify colourway approval before resolving palette roles.
  assertApprovedColourway(brand, colourway, { requireGround: true });

  const colors = resolveCardColors(brand, colourway);
  if (layoutOverrides.accentColor) colors.accent = normalizeHex(layoutOverrides.accentColor);
  if (layoutOverrides.textColor) {
    colors.text = normalizeHex(layoutOverrides.textColor);
    colors.muted = normalizeHex(layoutOverrides.textColor);
  }

  const displayFont = pickFont(fonts, "display");
  const monoFont = pickFont(fonts, "mono");
  const isAngle = brand.slug === "angle";
  const isAngleGames = brand.slug === "angle-games";
  const isNative = isAngle || isAngleGames;
  const domain = brand.url ? stripScheme(brand.url) : "";

  let bleedOps = [];
  let foregroundOps = [];
  let cutCommands = [];
  let bleedCommands = [];
  const logos = [];
  const textColors = [];
  let minOffsetPt = STICKER_SAFE_MARGIN_PT;

  // ---------------------------------------------------------------- SHAPE 1 & 2: CONTOURED ICON & HORIZONTAL LOCKUP
  if (shapeSpec.id === "icon" || shapeSpec.id === "horizontal") {
    const isIcon = shapeSpec.id === "icon";
    const resolvedLogo = resolveBrandLogo(brand, isIcon ? "icon" : "horizontal", colourway);
    const lockup = resolvedLogo.lockup;
    const probe = parseSvgToVectorShapes(resolvedLogo.svg, { fallbackFont: displayFont });
    const aspect = probe.viewBox.w / (probe.viewBox.h || 1);

    const targetMaxCut = isIcon ? 216 : 288; // 3.0 in for icon, 4.0 in for horizontal lockup
    const minBorder = isIcon ? 16 : 14;
    const minW = Math.max(minLogoWidthPt(brand, lockup), isIcon ? 24 : 72);

    // Solve cleanly for logo width so finished die-cut contour matches target physical size while honouring CLEAR.
    const unitClear = requiredClearSpacePt(brand, lockup, 1, 1 / aspect);
    let logoW;
    if (layoutOverrides.logoWidthPt !== undefined) {
      logoW = layoutOverrides.logoWidthPt;
    } else if (isIcon) {
      const denom = Math.max(1, 1 / aspect) + 2 * unitClear;
      logoW = Math.max(minW, (targetMaxCut - 4) / denom);
      // Cap very square icons so overall sticker stays around 2.6-3.0 in
      if (aspect < 1.35) logoW = Math.min(logoW, 136);
    } else {
      logoW = Math.max(minW, (targetMaxCut - 4) / (1 + 2 * unitClear));
    }

    const placed = placeLogoShapes(resolvedLogo, {
      x: 0,
      y: 0,
      width: logoW,
      fallbackFont: displayFont,
      isNative,
    });
    const art = collectArtworkPoints(placed.ops);
    const clearPt = requiredClearSpacePt(brand, lockup, art.bbox.w, art.bbox.h);
    const naturalOffset = Math.max(clearPt + 1, minBorder);
    const cutOffset = layoutOverrides.cutOffsetPt !== undefined ? layoutOverrides.cutOffsetPt : naturalOffset;

    const hull = convexHull(art.points);
    cutCommands = offsetConvexPolygon(hull, cutOffset);
    bleedCommands = offsetConvexPolygon(hull, Math.max(0.5, cutOffset + STICKER_BLEED_PT));

    bleedOps = [{ type: "path", commands: bleedCommands, fill: colors.ground }];
    foregroundOps = [...placed.ops];
    logos.push({ lockup, box: art.bbox, points: art.points, obstacles: [] });
    minOffsetPt = Math.max(STICKER_SAFE_MARGIN_PT, clearPt);
  }

  // ---------------------------------------------------------------- SHAPE 3: CIRCLE BADGE (3.0 × 3.0 in)
  else if (shapeSpec.id === "badge") {
    const baseR = 108; // 3.0 in diameter (216 pt)
    const r = layoutOverrides.cutOffsetPt !== undefined ? Math.max(10, baseR + (layoutOverrides.cutOffsetPt - 14)) : baseR;
    const cx = 0;
    const cy = 0;

    cutCommands = circleContourCommands(cx, cy, r);
    bleedCommands = circleContourCommands(cx, cy, r + STICKER_BLEED_PT);

    bleedOps.push({ type: "path", commands: bleedCommands, fill: colors.ground });

    const innerRingR = r - 11;
    const innerClip = circleContourCommands(cx, cy, innerRingR);
    if (isAngle) {
      bleedOps.push(
        ...buildDraftingGrid({
          bounds: { x: cx - innerRingR, y: cy - innerRingR, w: innerRingR * 2, h: innerRingR * 2 },
          originX: cx,
          originY: cy,
          ground: colors.ground,
          gridLine: colors.gridLine,
          gridOpacity: colors.gridOpacity * 0.85,
          pitch: 14,
          clipCommands: innerClip,
        }),
      );
    }

    // Concentric architectural framing ring & cardinal datum ticks (strictly inside CutContour by >= 10 pt)
    const ringColor = isAngle ? colors.hatchFrame : mixHex(colors.ground, colors.text, colors.dark ? 0.28 : 0.2);
    const accentRingColor = mixHex(colors.ground, colors.accent, colors.dark ? 0.55 : 0.42);
    foregroundOps.push({
      type: "path",
      commands: circleContourCommands(cx, cy, innerRingR),
      fill: "none",
      stroke: ringColor,
      strokeWidth: 0.9,
    });
    foregroundOps.push({
      type: "path",
      commands: circleContourCommands(cx, cy, innerRingR - 3.5),
      fill: "none",
      stroke: accentRingColor,
      strokeWidth: 0.45,
    });

    // Four cardinal datum ticks
    const tickColor = isAngle ? colors.accent : colors.markHex;
    const tickOuter = innerRingR;
    const tickInner = innerRingR - 7;
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ]) {
      foregroundOps.push({
        type: "line",
        x1: cx + dx * tickInner,
        y1: cy + dy * tickInner,
        x2: cx + dx * tickOuter,
        y2: cy + dy * tickOuter,
        stroke: tickColor,
        strokeWidth: 1.3,
        strokeLinecap: "butt",
      });
    }

    // Centered brand lockup (vertical for Angle & Angle Games; horizontal fallback for client brands without vertical)
    const resolvedLogo = resolveBrandLogo(brand, "vertical", colourway);
    const lockup = resolvedLogo.lockup;
    const probe = parseSvgToVectorShapes(resolvedLogo.svg, { fallbackFont: displayFont });
    const aspect = probe.viewBox.w / (probe.viewBox.h || 1);
    const maxW = lockup === "vertical" ? 114 : 148;
    const maxH = lockup === "vertical" ? 64 : 44;
    const naturalW = Math.min(maxW, maxH * aspect);
    const logoW = layoutOverrides.logoWidthPt ?? Math.max(minLogoWidthPt(brand, lockup), naturalW);
    const logoH = logoW / aspect;
    const logoX = cx - logoW / 2;
    const logoY = cy - logoH / 2 - (domain ? 5 : 0);

    const placed = placeLogoShapes(resolvedLogo, {
      x: logoX,
      y: logoY,
      width: logoW,
      fallbackFont: displayFont,
      isNative,
    });
    const logoArt = collectArtworkPoints(placed.ops);
    foregroundOps.push(...placed.ops);

    const obstacles = [];
    if (domain) {
      const label = isAngle ? domain.toUpperCase() : domain;
      let fontSize = 5.8;
      const maxLabelW = 112;
      const rawW = measureTextWidth(monoFont, label, { fontSize, trackingEm: 0.14, kerning: false });
      if (rawW > maxLabelW) fontSize = Math.max(4.6, (fontSize * maxLabelW) / rawW);
      const clearPt = requiredClearSpacePt(brand, lockup, placed.box.w, placed.box.h);
      const baselineY = Math.max(placed.box.y + placed.box.h + clearPt + fontSize + 4, cy + 62);
      const outlined = outlineText(monoFont, label, {
        x: cx,
        y: baselineY,
        fontSize,
        trackingEm: 0.14,
        align: "center",
        kerning: false,
      });
      foregroundOps.push({ type: "path", commands: outlined.commands, fill: colors.muted });
      obstacles.push({ ...outlined.bbox, label: "badge domain label" });
      textColors.push({ role: "badge domain", hex: colors.muted });
    }

    logos.push({ lockup, box: placed.box, points: logoArt.points, obstacles });
    minOffsetPt = STICKER_SAFE_MARGIN_PT;
  }

  // ---------------------------------------------------------------- SHAPE 4: MOTIF DIE-CUT (3.5 × 2.25 in)
  else if (shapeSpec.id === "motif") {
    const cutW = 252; // 3.5 in
    const cutH = 162; // 2.25 in
    const cornerR = isAngle ? 14 : 16;
    const shrink = layoutOverrides.cutOffsetPt !== undefined ? layoutOverrides.cutOffsetPt - 14 : 0;
    const effW = Math.max(60, cutW + shrink * 2);
    const effH = Math.max(40, cutH + shrink * 2);
    const x0 = -effW / 2;
    const y0 = -effH / 2;

    const core = isAngle
      ? chamferedRoundedRectCore(x0, y0, effW, effH, 30, cornerR)
      : roundedRectCore(x0, y0, effW, effH, cornerR);

    cutCommands = offsetConvexPolygon(core, cornerR);
    bleedCommands = offsetConvexPolygon(core, cornerR + STICKER_BLEED_PT);

    const bleedBounds = {
      x: x0 - STICKER_BLEED_PT,
      y: y0 - STICKER_BLEED_PT,
      w: effW + 2 * STICKER_BLEED_PT,
      h: effH + 2 * STICKER_BLEED_PT,
    };

    bleedOps.push({ type: "path", commands: bleedCommands, fill: colors.ground });

    if (isAngle) {
      bleedOps.push(
        ...buildDraftingGrid({
          bounds: bleedBounds,
          originX: x0,
          originY: y0,
          ground: colors.ground,
          gridLine: colors.gridLine,
          gridOpacity: colors.gridOpacity,
          pitch: 14,
        }),
      );
      bleedOps.push(
        ...buildAngleMotifOps({
          bounds: bleedBounds,
          ground: colors.ground,
          color: colors.motifColor,
          peak: Math.min(0.78, colors.motifPeak + 0.08),
        }),
      );
    } else if (typeof brand.motifSvg === "function") {
      bleedOps.push(
        ...buildCustomMotifOps({
          svg: brand.motifSvg({ width: 420, height: 420, color: colors.motifColor, peak: 1 }),
          bounds: bleedBounds,
          ground: colors.ground,
          fallbackColor: colors.motifColor,
          peak: Math.min(0.42, colors.motifPeak + 0.08),
        }),
      );
    } else {
      bleedOps.push(
        ...buildClientContourMotifOps({
          bounds: bleedBounds,
          ground: colors.ground,
          accentColor: colors.motifColor,
          dark: colors.dark,
        }),
      );
    }

    // Horizontal brand lockup anchored upper-left with generous breathing room
    const resolvedLogo = resolveBrandLogo(brand, "horizontal", colourway);
    const lockup = resolvedLogo.lockup;
    const defaultLogoW = isAngle ? 112 : isAngleGames ? 132 : 120;
    const logoW = layoutOverrides.logoWidthPt ?? Math.max(minLogoWidthPt(brand, lockup), defaultLogoW);
    const logoX = x0 + 24;
    const logoY = y0 + 28;

    const placed = placeLogoShapes(resolvedLogo, {
      x: logoX,
      y: logoY,
      width: logoW,
      fallbackFont: displayFont,
      isNative,
    });
    const logoArt = collectArtworkPoints(placed.ops);
    foregroundOps.push(...placed.ops);

    const obstacles = [];
    // Crisp accent datum bar anchored lower-left
    const barW = 28;
    const barH = 2.4;
    const barX = x0 + 24;
    const barY = y0 + effH - (domain ? 35 : 24);
    foregroundOps.push({
      type: "rect",
      x: barX,
      y: barY,
      w: barW,
      h: barH,
      fill: colors.accent,
    });
    obstacles.push({ x: barX, y: barY, w: barW, h: barH, label: "motif accent bar" });

    if (domain) {
      const label = isAngle ? domain.toUpperCase() : domain;
      const outlined = outlineText(monoFont, label, {
        x: barX,
        y: y0 + effH - 20,
        fontSize: 6.2,
        trackingEm: 0.12,
        kerning: false,
      });
      foregroundOps.push({ type: "path", commands: outlined.commands, fill: colors.muted });
      obstacles.push({ ...outlined.bbox, label: "motif domain label" });
      textColors.push({ role: "motif domain", hex: colors.muted });
    }

    logos.push({ lockup, box: placed.box, points: logoArt.points, obstacles });
    minOffsetPt = STICKER_SAFE_MARGIN_PT;
  }

  // ---------------------------------------------------------------- NORMALIZE COORDINATES INTO POSITIVE MEDIA SPACE
  const bleedSample = collectArtworkPoints([{ type: "path", commands: bleedCommands, fill: "#000000" }], { stepsPerCubic: 24 });
  const rawBleedBox = bleedSample.bbox;
  const shiftX = STICKER_MEDIA_GUTTER_PT - rawBleedBox.x;
  const shiftY = STICKER_MEDIA_GUTTER_PT - rawBleedBox.y;
  const shiftM = [1, 0, 0, 1, shiftX, shiftY];

  cutCommands = transformCommands(cutCommands, shiftM);
  bleedCommands = transformCommands(bleedCommands, shiftM);
  bleedOps = bleedOps.map((op) => shiftOp(op, shiftX, shiftY));
  foregroundOps = foregroundOps.map((op) => shiftOp(op, shiftX, shiftY));

  const shiftedLogos = logos.map((l) => ({
    ...l,
    box: shiftBox(l.box, shiftX, shiftY),
    points: l.points.map(([px, py]) => [px + shiftX, py + shiftY]),
    obstacles: l.obstacles.map((o) => shiftBox(o, shiftX, shiftY)),
  }));

  const fgArtwork = collectArtworkPoints(foregroundOps);
  const bleedBox = shiftBox(rawBleedBox, shiftX, shiftY);
  const mediaW = bleedBox.w + 2 * STICKER_MEDIA_GUTTER_PT;
  const mediaH = bleedBox.h + 2 * STICKER_MEDIA_GUTTER_PT;

  // ---------------------------------------------------------------- BRAND-RULE & CUT-CONTOUR ENFORCEMENT
  const clearance = assertStickerBrandRules(brand, {
    colourway,
    groundHex: colors.ground,
    markHex: colors.markHex,
    wordHex: colors.wordHex,
    cutCommands,
    artworkPoints: fgArtwork.points,
    minOffsetPt,
    textColors,
    logos: shiftedLogos,
  });

  const cutBox = clearance.contourBbox;
  const artBox = fgArtwork.bbox;
  const fullBox = { x: 0, y: 0, w: mediaW, h: mediaH };

  // ---------------------------------------------------------------- OUTPUTS: PDF + CUT SVG + TRIMMED SVG + PROOF SVG
  const pdfOps = [
    ...bleedOps.map((op) => ({ ...op, layer: "Artwork" })),
    ...foregroundOps.map((op) => ({ ...op, layer: "Artwork" })),
    {
      type: "path",
      commands: cutCommands,
      fill: "none",
      spotStroke: CUT_CONTOUR_SPOT_NAME,
      strokeWidth: CUT_CONTOUR_STROKE_PT,
      strokeLinejoin: "round",
      layer: CUT_CONTOUR_SPOT_NAME,
    },
  ];

  const pdf = writeVectorPdf({
    title: `${brand.name} Die-Cut Sticker (${shapeSpec.label})`,
    author: brand.name,
    mediaW,
    mediaH,
    bleedBox,
    trimBox: cutBox,
    artBox,
    colorMode,
    cropMarks: false,
    spotColors: [{ name: CUT_CONTOUR_SPOT_NAME, cmyk: [...CUT_CONTOUR_CMYK], overprint: true }],
    layers: ["Artwork", CUT_CONTOUR_SPOT_NAME],
    pages: [
      {
        ops: pdfOps,
        layerClips: { Artwork: bleedCommands },
      },
    ],
  });

  const cutSvg = buildCutContourSvg({
    viewBox: fullBox,
    title: `${brand.name} ${shapeSpec.label} die-cut sticker (CutContour)`,
    bleedOps,
    foregroundOps,
    bleedCommands,
    cutCommands,
  });

  const trimmedSvg = buildTrimmedStickerSvg({
    cutBox,
    title: `${brand.name} ${shapeSpec.label} die-cut sticker`,
    bleedOps,
    foregroundOps,
    cutCommands,
  });

  const proofSvg = buildStickerProofSvg({
    viewBox: fullBox,
    title: `${brand.name} ${shapeSpec.label} die-cut sticker proof`,
    bleedOps,
    foregroundOps,
    bleedCommands,
    cutCommands,
  });

  const pngW = Math.max(1, Math.round((cutBox.w / 72) * dpi));
  const pngH = Math.max(1, Math.round((cutBox.h / 72) * dpi));

  return {
    pdf,
    cutSvg,
    trimmedSvg,
    proofSvg,
    cutContour: {
      pathD: commandsToSvgPath(cutCommands),
      commands: cutCommands,
      bbox: cutBox,
      minClearancePt: clearance.minClearancePt,
      spotName: CUT_CONTOUR_SPOT_NAME,
      strokeHex: CUT_CONTOUR_HEX,
    },
    meta: {
      brand: brand.slug,
      brandName: brand.name,
      shape: shapeSpec.id,
      shapeLabel: shapeSpec.label,
      colourway,
      colorMode,
      cutPt: { w: +cutBox.w.toFixed(2), h: +cutBox.h.toFixed(2) },
      cutIn: { w: +(cutBox.w / 72).toFixed(2), h: +(cutBox.h / 72).toFixed(2) },
      bleedPt: STICKER_BLEED_PT,
      mediaPt: { w: +mediaW.toFixed(2), h: +mediaH.toFixed(2) },
      dpi,
      pngPx: { w: pngW, h: pngH },
      minClearancePt: +clearance.minClearancePt.toFixed(2),
      filenameBase: `${brand.slug}-sticker-${shapeSpec.id}-${colourway}`,
    },
  };
}

/**
 * Renders all four die-cut sticker shapes (`icon`, `horizontal`, `badge`, `motif`) for a brand in one call.
 */
export function renderStickerSet({
  brand,
  colourway,
  colorMode = "cmyk",
  dpi = STICKER_DPI,
  shapes = STICKER_SHAPES,
  fonts,
} = {}) {
  const list = [...shapes].map((s) => resolveStickerShape(s).id);
  const resolvedColourway = colourway ?? defaultCardColourway(brand);
  const stickers = {};
  for (const shape of list) {
    stickers[shape] = renderSticker({
      brand,
      shape,
      colourway: resolvedColourway,
      colorMode,
      dpi,
      fonts,
    });
  }
  return {
    brand: brand.slug,
    brandName: brand.name,
    colourway: resolvedColourway,
    colorMode,
    dpi,
    shapes: list,
    stickers,
    sheetFilenameBase: `${brand.slug}-stickers-${resolvedColourway}`,
  };
}

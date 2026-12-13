// Business card layout and unified vector renderer (PDF + trimmed SVG + press-proof SVG).
// Pure JS (runs identically in Node CLI and Storybook browser) so both call the exact same renderer
// and produce byte-for-byte identical press-ready PDFs with outlined fonts, bleed, crop marks and safe area.
import { defaultCardColourway, resolveCardColors } from "./brands.mjs";
import { mixHex, normalizeHex } from "./color.mjs";
import { writeVectorPdf } from "./pdf.mjs";
import { assertCardBrandRules } from "./rules.mjs";
import {
  commandsToSvgPath,
  fmt,
  measureTextWidth,
  outlineText,
  parseSvgToVectorShapes,
  transformCommands,
} from "./svg-vector.mjs";

const MM_TO_PT = 72 / 25.4;

/** Standard business card sizes in PostScript points (1 in = 72 pt). */
export const CARD_SIZES = Object.freeze({
  us: Object.freeze({
    id: "us",
    label: "US (3.5 × 2 in)",
    widthPt: 3.5 * 72, // 252 pt
    heightPt: 2.0 * 72, // 144 pt
    widthMm: 88.9,
    heightMm: 50.8,
  }),
  eu: Object.freeze({
    id: "eu",
    label: "ISO / EU (85 × 55 mm)",
    widthPt: 85 * MM_TO_PT, // 240.9449 pt
    heightPt: 55 * MM_TO_PT, // 155.9055 pt
    widthMm: 85,
    heightMm: 55,
  }),
});

/** Press bleed and safe-area constants (0.125 in = 9 pt). */
export const CARD_BLEED_PT = 0.125 * 72; // 9 pt (3.175 mm)
export const CARD_SAFE_INSET_PT = 0.125 * 72; // 9 pt (3.175 mm)
export const CARD_CROP_GUTTER_PT = 27; // 0.375 in margin around bleed for crop marks

const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

const stripScheme = (url) => clean(url).replace(/^https?:\/\//i, "").replace(/\/+$/, "");

/** Resolves size alias (`us`, `3.5x2`, `eu`, `iso`, `85x55`) to its `CARD_SIZES` entry. */
export function resolveCardSize(size = "us") {
  const key = String(size).trim().toLowerCase();
  if (key === "us" || key === "3.5x2" || key === "3.5x2in") return CARD_SIZES.us;
  if (key === "eu" || key === "iso" || key === "85x55" || key === "85x55mm") return CARD_SIZES.eu;
  throw new Error(`Unsupported business card size ${JSON.stringify(size)} (use "us" or "eu")`);
}

/**
 * Normalizes person fields, reusing `@angleos/brand/signature`'s field shape:
 * `{ name, title, email, phone, phones, site }`.
 */
export function normalizePerson(input = {}, brand) {
  let phone = clean(input.phone);
  if (!phone && Array.isArray(input.phones) && input.phones.length > 0) {
    const first = input.phones[0];
    if (typeof first === "string") {
      const m = /^([^:]*):(.*)$/.exec(first);
      phone = clean(m ? m[2] : first);
    } else if (first && typeof first === "object") {
      phone = clean(first.number);
    }
  }
  const siteRaw = clean(input.site) || (brand?.url ? stripScheme(brand.url) : "");
  const site = stripScheme(siteRaw);
  const person = {
    name: clean(input.name),
    title: clean(input.title),
    email: clean(input.email).toLowerCase(),
    phone,
    site,
  };
  if (!person.name) {
    throw new Error("Business card requires a non-empty person.name");
  }
  return person;
}

/** Places a parsed SVG logo into a bounding box `(x, y, width)` preserving exact aspect ratio. */
function placeLogoShapes(svg, { x, y, width, fallbackFont }) {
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
 * Draws the subtle architectural coordinate drafting grid (anglehq.net / @angleos/ui #315).
 * Pre-blended opaque colour against `ground` so PDFs need zero live transparency.
 */
function buildDraftingGrid({ bleedBox, trimBox, ground, gridLine, gridOpacity, pitch = 12 }) {
  const blended = mixHex(ground, gridLine, gridOpacity);
  const ops = [];
  const xStart = trimBox.x + Math.floor((bleedBox.x - trimBox.x) / pitch) * pitch;
  const yStart = trimBox.y + Math.floor((bleedBox.y - trimBox.y) / pitch) * pitch;

  for (let x = xStart; x <= bleedBox.x + bleedBox.w + 0.1; x += pitch) {
    ops.push({
      type: "line",
      x1: x,
      y1: bleedBox.y,
      x2: x,
      y2: bleedBox.y + bleedBox.h,
      stroke: blended,
      strokeWidth: 0.25,
    });
  }
  for (let y = yStart; y <= bleedBox.y + bleedBox.h + 0.1; y += pitch) {
    ops.push({
      type: "line",
      x1: bleedBox.x,
      y1: y,
      x2: bleedBox.x + bleedBox.w,
      y2: y,
      stroke: blended,
      strokeWidth: 0.25,
    });
  }
  return ops;
}

/**
 * Draws the framed 45-degree diagonal hatch datum rule beneath the name/title header
 * (echoing anglehq.net and @angleos/ui #315 Separator variant="hatch").
 */
function buildHatchDatumRule({ x, y, w, h = 3.5, frameColor, hatchColor, accentColor, accentWidth = 18 }) {
  const ops = [];
  const step = 3.5;

  // Top and bottom hairlines
  ops.push({ type: "line", x1: x, y1: y, x2: x + w, y2: y, stroke: frameColor, strokeWidth: 0.35 });
  ops.push({ type: "line", x1: x, y1: y + h, x2: x + w, y2: y + h, stroke: frameColor, strokeWidth: 0.35 });

  // Clipped 45-degree diagonal hatch strokes spanning the band
  const clip = { x, y, w, h };
  for (let dx = -h; dx < w + h; dx += step) {
    ops.push({
      type: "line",
      x1: x + dx,
      y1: y + h,
      x2: x + dx + h,
      y2: y,
      stroke: hatchColor,
      strokeWidth: 0.4,
      clip,
    });
  }

  // Crisp architectural datum bar on the left anchor
  ops.push({
    type: "rect",
    x,
    y: y - 0.15,
    w: Math.min(accentWidth, w),
    h: h + 0.3,
    fill: accentColor,
  });
  return ops;
}

/**
 * Draws a crisp horizontal hairline with a left accent anchor bar for non-Angle brands (Angle Games, client brands).
 */
function buildCleanDatumRule({ x, y, w, h = 1.6, lineColor, accentColor, accentWidth = 20 }) {
  return [
    { type: "line", x1: x, y1: y + h / 2, x2: x + w, y2: y + h / 2, stroke: lineColor, strokeWidth: 0.45 },
    { type: "rect", x, y, w: Math.min(accentWidth, w), h, fill: accentColor },
  ];
}

/**
 * Draws Angle's signature 45-degree line motif (brand.js pp. 1, 20-22) as RIP-safe pre-blended vector segments
 * (zero PDF transparency flattening artifacts, exact fade into the card ground).
 */
function buildAngleMotifOps({ bleedBox, ground, color, peak = 0.68, diagonals = 4, horizontals = 6, sizeFactor = 0.96, weight = 0.9 }) {
  const W = bleedBox.w;
  const H = bleedBox.h;
  const ox = bleedBox.x;
  const oy = bleedBox.y;
  const size = H * sizeFactor;
  const x0 = W - size * 0.72;
  const stroke = 0.018 * size * weight;
  const pitch = 0.098 * size;
  const hPitch = 0.075 * size;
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

/** Places a custom SVG motif (such as Angle Games petals or a client brand motif) pre-blended into the ground. */
function buildCustomMotifOps({ svg, bleedBox, ground, fallbackColor, peak = 0.28 }) {
  const parsed = parseSvgToVectorShapes(svg);
  const scale = bleedBox.h / parsed.viewBox.h;
  const w = parsed.viewBox.w * scale;
  const x = bleedBox.x + bleedBox.w - w;
  const y = bleedBox.y;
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

/** Draws subtle architectural brand accent bars on the back face when a client brand provides no motifSvg. */
function buildClientBackAccent({ trimBox, ground, accentColor }) {
  const inset = 10.5;
  const stroke = mixHex(ground, accentColor, 0.36);
  return [
    {
      type: "rect",
      x: trimBox.x + inset,
      y: trimBox.y + inset,
      w: trimBox.w - 2 * inset,
      h: trimBox.h - 2 * inset,
      fill: "none",
      stroke,
      strokeWidth: 0.45,
    },
    {
      type: "rect",
      x: trimBox.x + trimBox.w / 2 - 18,
      y: trimBox.y + inset - 0.6,
      w: 36,
      h: 1.2,
      fill: accentColor,
    },
  ];
}

/** Serializes a page's vector ops into an SVG string (either trimmed to TrimBox or full press-proof with crop marks). */
function opsToSvg(ops, { viewBox, title, cropMarks, bleedBox, trimBox, safeBox, showGuides = false }) {
  const parts = [];
  let clipId = 0;
  const defs = [];

  for (const op of ops) {
    const hasFill = op.fill && op.fill !== "none";
    const hasStroke = op.stroke && op.stroke !== "none" && (op.strokeWidth ?? 0) > 0;
    if (!hasFill && !hasStroke) continue;

    let clipAttr = "";
    if (op.clip) {
      const id = `c${++clipId}`;
      defs.push(`<clipPath id="${id}"><rect x="${fmt(op.clip.x)}" y="${fmt(op.clip.y)}" width="${fmt(op.clip.w)}" height="${fmt(op.clip.h)}"/></clipPath>`);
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

  let overlay = "";
  if (cropMarks && bleedBox && trimBox) {
    const offset = 3;
    const len = 15;
    const tx0 = trimBox.x;
    const tx1 = trimBox.x + trimBox.w;
    const ty0 = trimBox.y;
    const ty1 = trimBox.y + trimBox.h;
    const bx0 = bleedBox.x;
    const bx1 = bleedBox.x + bleedBox.w;
    const by0 = bleedBox.y;
    const by1 = bleedBox.y + bleedBox.h;
    const line = (x1, y1, x2, y2) => `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}"/>`;
    overlay +=
      `<g stroke="#111111" stroke-width="0.35" fill="none">` +
      line(tx0, by0 - offset, tx0, by0 - offset - len) +
      line(bx0 - offset, ty0, bx0 - offset - len, ty0) +
      line(tx1, by0 - offset, tx1, by0 - offset - len) +
      line(bx1 + offset, ty0, bx1 + offset + len, ty0) +
      line(tx0, by1 + offset, tx0, by1 + offset + len) +
      line(bx0 - offset, ty1, bx0 - offset - len, ty1) +
      line(tx1, by1 + offset, tx1, by1 + offset + len) +
      line(bx1 + offset, ty1, bx1 + offset + len, ty1) +
      `</g>`;
  }
  if (showGuides && trimBox && safeBox) {
    overlay +=
      `<rect x="${fmt(trimBox.x)}" y="${fmt(trimBox.y)}" width="${fmt(trimBox.w)}" height="${fmt(trimBox.h)}" fill="none" stroke="#00A3FF" stroke-width="0.35" stroke-dasharray="2 2"/>` +
      `<rect x="${fmt(safeBox.x)}" y="${fmt(safeBox.y)}" width="${fmt(safeBox.w)}" height="${fmt(safeBox.h)}" fill="none" stroke="#00C48C" stroke-width="0.35" stroke-dasharray="1.5 1.5"/>`;
  }

  const esc = (s) => String(s).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]);
  const defsBlock = defs.length ? `<defs>${defs.join("")}</defs>` : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(viewBox.x)} ${fmt(viewBox.y)} ${fmt(viewBox.w)} ${fmt(viewBox.h)}" width="${fmt(viewBox.w)}" height="${fmt(viewBox.h)}" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>${defsBlock}${parts.join("")}${overlay}</svg>\n`
  );
}

/** Selects the right loaded opentype.js font for a role (`display`, `sans`, `mono`). */
function pickFont(fonts, role) {
  const f = fonts?.[role] ?? fonts?.sans ?? fonts?.display ?? fonts?.mono;
  if (!f || typeof f.charToGlyph !== "function") {
    throw new Error(`Missing loaded opentype.js font for role "${role}"`);
  }
  return f;
}

/**
 * Renders a complete business card (front + back) for any PrintBrand, enforcing all brand rules
 * (approved colourway, clear space, minimum logo size, logoRules/contrast, safe area).
 *
 * Returns:
 * - `pdf`: Uint8Array (2-page vector PDF with /MediaBox, /BleedBox, /TrimBox, /ArtBox, crop marks, outlined fonts)
 * - `frontSvg` / `backSvg`: trimmed 1:1 card artwork SVGs (outlined paths, square trimmed corners)
 * - `frontProofSvg` / `backProofSvg`: full-sheet press proofs with bleed, crop marks and trim/safe guides
 * - `meta`: dimensions, colourway, colour mode, normalized person, suggested filename base
 */
export function renderBusinessCard({
  brand,
  person: rawPerson,
  colourway: requestedColourway,
  size: requestedSize = "us",
  colorMode = "cmyk",
  fonts,
  layoutOverrides = {},
} = {}) {
  if (!brand || typeof brand.logoSvg !== "function") {
    throw new Error("renderBusinessCard requires a PrintBrand object (from anglePrintBrand() or brand.toPrint())");
  }
  if (colorMode !== "cmyk" && colorMode !== "rgb") {
    throw new Error(`Unsupported colorMode ${JSON.stringify(colorMode)} (use "cmyk" or "rgb")`);
  }

  const colourway = requestedColourway ?? defaultCardColourway(brand);
  const size = resolveCardSize(requestedSize);
  const person = normalizePerson(rawPerson, brand);

  // First check colourway approval before resolving palette roles.
  assertCardBrandRules(brand, {
    colourway,
    trimBox: { x: 0, y: 0, w: size.widthPt, h: size.heightPt },
  });

  const colors = resolveCardColors(brand, colourway);
  if (layoutOverrides.nameColor) colors.text = normalizeHex(layoutOverrides.nameColor);
  if (layoutOverrides.accentColor) colors.accent = normalizeHex(layoutOverrides.accentColor);

  const bleed = CARD_BLEED_PT;
  const gutter = CARD_CROP_GUTTER_PT;
  const trimX = gutter + bleed;
  const trimY = gutter + bleed;
  const trimW = size.widthPt;
  const trimH = size.heightPt;
  const mediaW = trimW + 2 * (bleed + gutter);
  const mediaH = trimH + 2 * (bleed + gutter);

  const bleedBox = { x: gutter, y: gutter, w: trimW + 2 * bleed, h: trimH + 2 * bleed };
  const trimBox = { x: trimX, y: trimY, w: trimW, h: trimH };
  const safeBox = {
    x: trimX + CARD_SAFE_INSET_PT,
    y: trimY + CARD_SAFE_INSET_PT,
    w: trimW - 2 * CARD_SAFE_INSET_PT,
    h: trimH - 2 * CARD_SAFE_INSET_PT,
  };

  const displayFont = pickFont(fonts, "display");
  const sansFont = pickFont(fonts, "sans");
  const monoFont = pickFont(fonts, "mono");

  const isAngle = brand.slug === "angle";
  const isAngleGames = brand.slug === "angle-games";

  // ---------------------------------------------------------------- FRONT FACE
  const frontOps = [];
  frontOps.push({ type: "rect", x: bleedBox.x, y: bleedBox.y, w: bleedBox.w, h: bleedBox.h, fill: colors.ground });

  // Architectural drafting grid (Angle flagship & subtle coordinate texture on all brands)
  if (isAngle) {
    frontOps.push(
      ...buildDraftingGrid({
        bleedBox,
        trimBox,
        ground: colors.ground,
        gridLine: colors.gridLine,
        gridOpacity: colors.gridOpacity,
        pitch: 12,
      }),
    );
  }

  // Logo placement (top-left, comfortably inside safe area and clear space)
  const padX = 18;
  const padTop = 17;
  const defaultFrontLogoW = isAngle ? 78 : isAngleGames ? 116 : 86;
  const frontLogoW = layoutOverrides.frontLogoWidthPt ?? defaultFrontLogoW;
  const frontLogoX = layoutOverrides.frontLogoX ?? trimX + padX;
  const frontLogoY = layoutOverrides.frontLogoY ?? trimY + padTop;

  const frontLogoSvg = brand.logoSvg({ lockup: "horizontal", colourway });
  const frontLogo = placeLogoShapes(frontLogoSvg, {
    x: frontLogoX,
    y: frontLogoY,
    width: frontLogoW,
    fallbackFont: displayFont,
  });
  frontOps.push(...frontLogo.ops);

  // Name & Title typography
  const textX = trimX + padX;
  const maxTextW = trimW - 2 * padX;
  const nameText = isAngle ? person.name.toUpperCase() : person.name;
  const nameTracking = isAngle ? 0.08 : 0.01;
  let nameSize = isAngle ? 9.5 : 11.5;
  const rawNameW = measureTextWidth(displayFont, nameText, { fontSize: nameSize, trackingEm: nameTracking });
  if (rawNameW > maxTextW) {
    nameSize = Math.max(6.5, (nameSize * maxTextW) / rawNameW);
  }

  const nameBaselineY = layoutOverrides.nameBaselineY ?? trimY + Math.round(trimH * 0.44);
  const nameOutline = outlineText(displayFont, nameText, {
    x: textX,
    y: nameBaselineY,
    fontSize: nameSize,
    trackingEm: nameTracking,
  });
  frontOps.push({ type: "path", commands: nameOutline.commands, fill: colors.text });

  const frontObstacles = [{ ...nameOutline.bbox, label: "person name" }];
  const frontSafeElements = [{ ...frontLogo.box, label: "front logo" }, { ...nameOutline.bbox, label: "person name" }];

  let cursorY = nameBaselineY;
  if (person.title) {
    let titleSize = 7.4;
    const rawTitleW = measureTextWidth(sansFont, person.title, { fontSize: titleSize });
    if (rawTitleW > maxTextW) titleSize = Math.max(5.8, (titleSize * maxTextW) / rawTitleW);
    const titleY = nameBaselineY + 11.5;
    const titleOutline = outlineText(sansFont, person.title, {
      x: textX,
      y: titleY,
      fontSize: titleSize,
    });
    frontOps.push({ type: "path", commands: titleOutline.commands, fill: colors.muted });
    frontObstacles.push({ ...titleOutline.bbox, label: "person title" });
    frontSafeElements.push({ ...titleOutline.bbox, label: "person title" });
    cursorY = titleY;
  }

  // Datum rule beneath name/title: Angle gets the 45-degree diagonal hatch datum rule (anglehq.net / #315);
  // other brands get a clean hairline with their brand accent bar.
  const datumY = cursorY + 8.5;
  const datumH = isAngle ? 3.5 : 1.6;
  if (isAngle) {
    frontOps.push(
      ...buildHatchDatumRule({
        x: textX,
        y: datumY,
        w: maxTextW,
        h: datumH,
        frameColor: colors.hatchFrame,
        hatchColor: colors.hatchStroke,
        accentColor: colors.hatchAccent,
        accentWidth: 22,
      }),
    );
  } else {
    frontOps.push(
      ...buildCleanDatumRule({
        x: textX,
        y: datumY,
        w: maxTextW,
        h: datumH,
        lineColor: colors.hatchFrame,
        accentColor: colors.hatchAccent,
        accentWidth: 20,
      }),
    );
  }
  const datumBox = { x: textX, y: datumY, w: maxTextW, h: datumH, label: "datum rule" };
  frontObstacles.push(datumBox);
  frontSafeElements.push(datumBox);

  // Contact lines (Geist Mono, tabular numerals)
  const contactLines = [];
  if (person.email) contactLines.push({ text: person.email, color: colors.text, label: "email" });
  if (person.phone) contactLines.push({ text: person.phone, color: colors.muted, label: "phone" });
  if (person.site) contactLines.push({ text: person.site, color: colors.accent, label: "site" });

  const lineLeading = 10.2;
  const bottomMargin = 16;
  const lastLineY = trimY + trimH - bottomMargin;
  const firstContactY = Math.max(datumY + datumH + 12, lastLineY - (Math.max(1, contactLines.length) - 1) * lineLeading);

  contactLines.forEach((item, idx) => {
    let monoSize = 6.75;
    const rawW = measureTextWidth(monoFont, item.text, { fontSize: monoSize, trackingEm: 0.02 });
    if (rawW > maxTextW) monoSize = Math.max(5.2, (monoSize * maxTextW) / rawW);
    const y = firstContactY + idx * lineLeading;
    const outlined = outlineText(monoFont, item.text, {
      x: textX,
      y,
      fontSize: monoSize,
      trackingEm: 0.02,
      kerning: false, // strict tabular monospace alignment
    });
    frontOps.push({ type: "path", commands: outlined.commands, fill: item.color });
    frontObstacles.push({ ...outlined.bbox, label: item.label });
    frontSafeElements.push({ ...outlined.bbox, label: item.label });
  });

  // ---------------------------------------------------------------- BACK FACE
  const backOps = [];
  backOps.push({ type: "rect", x: bleedBox.x, y: bleedBox.y, w: bleedBox.w, h: bleedBox.h, fill: colors.ground });

  if (isAngle) {
    backOps.push(
      ...buildDraftingGrid({
        bleedBox,
        trimBox,
        ground: colors.ground,
        gridLine: colors.gridLine,
        gridOpacity: colors.gridOpacity,
        pitch: 12,
      }),
    );
    backOps.push(
      ...buildAngleMotifOps({
        bleedBox,
        ground: colors.ground,
        color: colors.motifColor,
        peak: colors.motifPeak,
      }),
    );
  } else if (typeof brand.motifSvg === "function") {
    backOps.push(
      ...buildCustomMotifOps({
        svg: brand.motifSvg({ width: 420, height: 420, color: colors.motifColor, peak: 1 }),
        bleedBox,
        ground: colors.ground,
        fallbackColor: colors.motifColor,
        peak: colors.motifPeak,
      }),
    );
  } else {
    backOps.push(
      ...buildClientBackAccent({
        trimBox,
        ground: colors.ground,
        accentColor: colors.motifColor,
      }),
    );
  }

  // Centered brand lockup on Back face
  const defaultBackLogoW = isAngle ? 108 : isAngleGames ? 132 : 112;
  const backLogoW = layoutOverrides.backLogoWidthPt ?? defaultBackLogoW;
  const backLogoSvg = brand.logoSvg({ lockup: "horizontal", colourway });
  const parsedBackLogo = parseSvgToVectorShapes(backLogoSvg, { fallbackFont: displayFont });
  const backLogoH = (parsedBackLogo.viewBox.h / parsedBackLogo.viewBox.w) * backLogoW;
  const backLogoX = layoutOverrides.backLogoX ?? trimX + (trimW - backLogoW) / 2;
  const backLogoY = layoutOverrides.backLogoY ?? trimY + (trimH - backLogoH) / 2 - (person.site ? 5 : 0);

  const backLogo = placeLogoShapes(backLogoSvg, {
    x: backLogoX,
    y: backLogoY,
    width: backLogoW,
    fallbackFont: displayFont,
  });
  backOps.push(...backLogo.ops);

  const backObstacles = [];
  const backSafeElements = [{ ...backLogo.box, label: "back logo" }];

  if (person.site) {
    const siteSize = 6.5;
    const siteY = isAngle ? trimY + trimH - 18 : trimY + trimH - 22;
    const siteOutline = outlineText(monoFont, person.site, {
      x: isAngle ? trimX + padX : trimX + trimW / 2,
      y: siteY,
      fontSize: siteSize,
      trackingEm: isAngle ? 0.12 : 0.14,
      align: isAngle ? "left" : "center",
      kerning: false,
    });
    backOps.push({ type: "path", commands: siteOutline.commands, fill: colors.muted });
    backObstacles.push({ ...siteOutline.bbox, label: "back site URL" });
    backSafeElements.push({ ...siteOutline.bbox, label: "back site URL" });
  }

  // ---------------------------------------------------------------- BRAND-RULE ENFORCEMENT
  assertCardBrandRules(brand, {
    colourway,
    groundHex: colors.ground,
    markHex: colors.markHex,
    wordHex: colors.wordHex,
    trimBox,
    safeBox,
    textColors: [
      { role: "primary text", hex: colors.text },
      { role: "muted text", hex: colors.muted },
      { role: "accent text", hex: colors.accent },
    ],
    logos: [
      { lockup: "horizontal", box: frontLogo.box, obstacles: frontObstacles },
      { lockup: "horizontal", box: backLogo.box, obstacles: backObstacles },
    ],
    safeElements: [...frontSafeElements, ...backSafeElements],
  });

  // ---------------------------------------------------------------- OUTPUTS (PDF + SVG)
  const pdf = writeVectorPdf({
    title: `${brand.name} Business Card — ${person.name}`,
    author: brand.name,
    mediaW,
    mediaH,
    bleedBox,
    trimBox,
    artBox: safeBox,
    colorMode,
    cropMarks: true,
    pages: [{ ops: frontOps }, { ops: backOps }],
  });

  const frontSvg = opsToSvg(frontOps, {
    viewBox: trimBox,
    title: `${brand.name} business card front — ${person.name}`,
    cropMarks: false,
  });
  const backSvg = opsToSvg(backOps, {
    viewBox: trimBox,
    title: `${brand.name} business card back`,
    cropMarks: false,
  });
  const fullBox = { x: 0, y: 0, w: mediaW, h: mediaH };
  const frontProofSvg = opsToSvg(frontOps, {
    viewBox: fullBox,
    title: `${brand.name} business card front proof — ${person.name}`,
    cropMarks: true,
    bleedBox,
    trimBox,
    safeBox,
    showGuides: true,
  });
  const backProofSvg = opsToSvg(backOps, {
    viewBox: fullBox,
    title: `${brand.name} business card back proof`,
    cropMarks: true,
    bleedBox,
    trimBox,
    safeBox,
    showGuides: true,
  });

  const slugPerson = person.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "card";

  return {
    pdf,
    frontSvg,
    backSvg,
    frontProofSvg,
    backProofSvg,
    meta: {
      brand: brand.slug,
      brandName: brand.name,
      colourway,
      size: size.id,
      sizeLabel: size.label,
      colorMode,
      trimPt: { w: trimW, h: trimH },
      bleedPt: bleed,
      safeInsetPt: CARD_SAFE_INSET_PT,
      mediaPt: { w: mediaW, h: mediaH },
      person,
      filenameBase: `${brand.slug}-${slugPerson}-${colourway}-${size.id}`,
    },
  };
}

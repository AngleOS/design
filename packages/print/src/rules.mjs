// Brand-rule enforcement for @angleos/print.
// Every violation throws PrintBrandRuleError with a machine-readable `code` and concrete measurements.
import { CLEAR, MIN_WIDTH, lockups, palette as anglePalette } from "@angleos/brand";
import { contrast, isDarkHex, normalizeHex } from "./color.mjs";
import { measureCutContourClearance } from "./contour.mjs";

/** CSS px to print PostScript pt (96 CSS px = 72 pt = 1 inch). */
export const CSS_PX_TO_PT = 72 / 96;

/** Minimum contrast ratios enforced on print layouts. */
export const PRINT_CONTRAST = Object.freeze({
  logo: 3.0,
  text: 4.5,
});

export class PrintBrandRuleError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {Record<string, unknown>} [details]
   */
  constructor(code, message, details = {}) {
    super(message);
    this.name = "PrintBrandRuleError";
    this.code = code;
    this.details = details;
  }
}

/**
 * Validates that `colourway` is approved for `brand` and has a solid card ground (not a transparent mono overlay).
 */
export function assertApprovedColourway(brand, colourway, { requireGround = true } = {}) {
  const cw = brand?.colourways && Object.hasOwn(brand.colourways, colourway) ? brand.colourways[colourway] : undefined;
  if (!cw) {
    const approved = Object.keys(brand?.colourways ?? {}).join(", ");
    throw new PrintBrandRuleError(
      "UNAPPROVED_COLOURWAY",
      `${brand?.name ?? "Brand"}: unapproved colourway ${JSON.stringify(colourway)} (approved: ${approved})`,
      { brand: brand?.slug, colourway, approved: Object.keys(brand?.colourways ?? {}) },
    );
  }
  if (requireGround && !cw.groundHex) {
    const solid = Object.entries(brand.colourways)
      .filter(([, v]) => Boolean(v.groundHex))
      .map(([k]) => k);
    throw new PrintBrandRuleError(
      "UNAPPROVED_COLOURWAY",
      `${brand.name}: colourway ${JSON.stringify(colourway)} has no solid ground (mono colourways are for photos/overlays; use one of: ${solid.join(", ")})`,
      { brand: brand.slug, colourway, solid },
    );
  }
  return cw;
}

/**
 * Returns the minimum print width in pt for `lockup` under `brand`, derived from `brand.rules.minWidth` (or Angle's
 * `MIN_WIDTH` for Angle).
 */
export function minLogoWidthPt(brand, lockup = "horizontal") {
  const minWidthMap = brand?.rules?.minWidth;
  const rulePx = minWidthMap && Object.hasOwn(minWidthMap, lockup) ? minWidthMap[lockup] : undefined;
  const fallbackPx = brand?.slug === "angle" && Object.hasOwn(MIN_WIDTH, lockup) ? MIN_WIDTH[lockup] : undefined;
  const minPx = rulePx ?? fallbackPx;
  if (typeof minPx !== "number" || minPx <= 0) return 0;
  return minPx * CSS_PX_TO_PT;
}

/**
 * Enforces `MIN_WIDTH`: throws `UNDERSIZED_LOGO` if `widthPt` is narrower than the brand's minimum width.
 */
export function assertMinLogoWidth(brand, lockup, widthPt) {
  const minPt = minLogoWidthPt(brand, lockup);
  if (minPt > 0 && widthPt < minPt - 1e-4) {
    const minPx = minPt / CSS_PX_TO_PT;
    throw new PrintBrandRuleError(
      "UNDERSIZED_LOGO",
      `${brand.name}: ${lockup} logo width ${widthPt.toFixed(2)} pt is below minimum ${minPt.toFixed(2)} pt (${minPx} px)`,
      { brand: brand.slug, lockup, widthPt, minPt, minPx },
    );
  }
}

/**
 * Computes required clear-space padding (in pt on each of the four sides) for a rendered logo box.
 * - For Angle (`CLEAR = WORD.h` from `@angleos/brand`): exact cap height scaled to the rendered lockup width.
 * - For brands providing `clearSpaceRatio`: `clearSpaceRatio * logoHeightPt` (or `clearSpaceWidthRatio * logoWidthPt`).
 * - Default fallback for client manifests: 0.25 * logoHeightPt (conservative one-quarter height minimum).
 */
export function requiredClearSpacePt(brand, lockup, logoWidthPt, logoHeightPt) {
  if (brand?.slug === "angle" && Object.hasOwn(lockups, lockup)) {
    return (CLEAR / lockups[lockup].w) * logoWidthPt;
  }
  if (typeof brand?.clearSpaceRatio === "number" && brand.clearSpaceRatio > 0) {
    return brand.clearSpaceRatio * logoHeightPt;
  }
  const desc = String(brand?.rules?.clearSpace ?? "").toLowerCase();
  if (desc.includes("cap")) return 0.55 * logoHeightPt;
  if (desc.includes("wave")) return 0.25 * logoHeightPt;
  return 0.25 * logoHeightPt;
}

/** Axis-aligned box intersection test (strict interior overlap, with tiny tolerance for touching hairlines). */
export function boxesOverlap(a, b, eps = 1e-3) {
  return (
    a.x < b.x + b.w - eps &&
    a.x + a.w > b.x + eps &&
    a.y < b.y + b.h - eps &&
    a.y + a.h > b.y + eps
  );
}

/**
 * Enforces logo clear space (`CLEAR`):
 * 1. The logo's clear-space box `[x - clear, y - clear, w + 2*clear, h + 2*clear]` must sit inside `trimBox`.
 * 2. No foreground obstacle box (`obstacles`: text blocks, divider rules, other marks) may enter the clear-space box.
 */
export function assertClearSpace(brand, { lockup = "horizontal", logoBox, trimBox, obstacles = [] }) {
  const clearPt = requiredClearSpacePt(brand, lockup, logoBox.w, logoBox.h);
  const exclusion = {
    x: logoBox.x - clearPt,
    y: logoBox.y - clearPt,
    w: logoBox.w + 2 * clearPt,
    h: logoBox.h + 2 * clearPt,
  };

  if (
    exclusion.x < trimBox.x - 1e-3 ||
    exclusion.y < trimBox.y - 1e-3 ||
    exclusion.x + exclusion.w > trimBox.x + trimBox.w + 1e-3 ||
    exclusion.y + exclusion.h > trimBox.y + trimBox.h + 1e-3
  ) {
    throw new PrintBrandRuleError(
      "CLEAR_SPACE_BREACH",
      `${brand.name}: ${lockup} logo breaches trim clear space (requires ${clearPt.toFixed(2)} pt on every side)`,
      { brand: brand.slug, lockup, clearPt, exclusion, trimBox },
    );
  }

  for (const obstacle of obstacles) {
    if (boxesOverlap(exclusion, obstacle)) {
      throw new PrintBrandRuleError(
        "CLEAR_SPACE_BREACH",
        `${brand.name}: "${obstacle.label ?? "element"}" intrudes into ${lockup} logo clear space (${clearPt.toFixed(2)} pt required around logo)`,
        { brand: brand.slug, lockup, clearPt, exclusion, obstacle },
      );
    }
  }
  return clearPt;
}

/** Enforces that every placed foreground element stays inside the card's safe area. */
export function assertSafeArea(brand, safeBox, elements = []) {
  for (const el of elements) {
    if (
      el.x < safeBox.x - 1e-3 ||
      el.y < safeBox.y - 1e-3 ||
      el.x + el.w > safeBox.x + safeBox.w + 1e-3 ||
      el.y + el.h > safeBox.y + safeBox.h + 1e-3
    ) {
      throw new PrintBrandRuleError(
        "SAFE_AREA_BREACH",
        `${brand.name}: "${el.label ?? "element"}" extends outside safe area`,
        { brand: brand.slug, element: el, safeBox },
      );
    }
  }
}

/**
 * Enforces `logoRules` and print legibility rules:
 * - No Pear (#E3EF26) text on white / light ground (Angle rule: 1.2:1 contrast).
 * - Every text colour must achieve >= 4.5:1 contrast against the ground.
 * - Logo mark and wordmark must achieve >= 3.0:1 contrast against the ground.
 */
export function assertLogoAndColorRules(brand, { groundHex, markHex, wordHex, textColors = [] }) {
  const ground = normalizeHex(groundHex);
  const lightGround = !isDarkHex(ground);

  if (markHex) {
    const mark = normalizeHex(markHex);
    const ratio = contrast(mark, ground);
    if (ratio < PRINT_CONTRAST.logo) {
      throw new PrintBrandRuleError(
        "LOGO_RULE_VIOLATION",
        `${brand.name}: logo mark ${mark} on ${ground} fails ${PRINT_CONTRAST.logo}:1 contrast (${ratio.toFixed(2)}:1)`,
        { brand: brand.slug, role: "mark", fg: mark, bg: ground, ratio, min: PRINT_CONTRAST.logo },
      );
    }
  }

  if (wordHex) {
    const word = normalizeHex(wordHex);
    const ratio = contrast(word, ground);
    if (ratio < PRINT_CONTRAST.logo) {
      throw new PrintBrandRuleError(
        "LOGO_RULE_VIOLATION",
        `${brand.name}: logo wordmark ${word} on ${ground} fails ${PRINT_CONTRAST.logo}:1 contrast (${ratio.toFixed(2)}:1)`,
        { brand: brand.slug, role: "wordmark", fg: word, bg: ground, ratio, min: PRINT_CONTRAST.logo },
      );
    }
  }

  for (const item of textColors) {
    const fg = normalizeHex(item.hex);
    if (fg === anglePalette.pear.hex && lightGround) {
      throw new PrintBrandRuleError(
        "LOGO_RULE_VIOLATION",
        `${brand.name}: Pear (${fg}) text is forbidden on light/white ground ${ground} (logoRules: use Castleton or Night)`,
        { brand: brand.slug, role: item.role, fg, bg: ground },
      );
    }
    const ratio = contrast(fg, ground);
    if (ratio < PRINT_CONTRAST.text) {
      throw new PrintBrandRuleError(
        "LOGO_RULE_VIOLATION",
        `${brand.name}: ${item.role ?? "text"} colour ${fg} on ${ground} fails WCAG AA ${PRINT_CONTRAST.text}:1 contrast (${ratio.toFixed(2)}:1)`,
        { brand: brand.slug, role: item.role, fg, bg: ground, ratio, min: PRINT_CONTRAST.text },
      );
    }
  }
}

/**
 * Runs the full print brand-rule check suite on a card specification: colourway, logo rules, minimum width,
 * clear space, and safe area.
 */
export function assertCardBrandRules(brand, spec) {
  const cw = assertApprovedColourway(brand, spec.colourway, { requireGround: true });
  const groundHex = spec.groundHex ?? cw.groundHex;
  const markHex = spec.markHex ?? cw.markHex;
  const wordHex = spec.wordHex ?? cw.wordHex;

  assertLogoAndColorRules(brand, {
    groundHex,
    markHex,
    wordHex,
    textColors: spec.textColors ?? [],
  });

  for (const logo of spec.logos ?? []) {
    assertMinLogoWidth(brand, logo.lockup ?? "horizontal", logo.box.w);
    assertClearSpace(brand, {
      lockup: logo.lockup ?? "horizontal",
      logoBox: logo.box,
      trimBox: spec.trimBox,
      obstacles: logo.obstacles ?? [],
    });
  }

  if (spec.safeBox && spec.safeElements) {
    assertSafeArea(brand, spec.safeBox, spec.safeElements);
  }
}

// ---------------------------------------------------------------- Embroidery validation rules

/** PostScript points per inch (72 pt = 1 in). */
export const PT_PER_IN = 72;

/**
 * Commercial flat-embroidery technical minimums (aligned with Printful and commercial digitizers):
 * - 1–3 flat thread colours
 * - zero gradients, filters, masks, or opacity fades
 * - minimum satin-stitch / stroke width: 0.05 in (1.27 mm, 3.6 pt)
 * - minimum negative-space gap: 0.04 in (1.0 mm, 2.88 pt)
 * - minimum embroidered lettering cap height: 0.25 in (6.35 mm, 18 pt)
 */
export const EMBROIDERY_RULES = Object.freeze({
  minColors: 1,
  maxColors: 3,
  minLineWidthIn: 0.05,
  minLineWidthPt: 0.05 * PT_PER_IN, // 3.6 pt (1.27 mm)
  minGapWidthIn: 0.04,
  minGapWidthPt: 0.04 * PT_PER_IN, // 2.88 pt (1.016 mm)
  minLetterHeightIn: 0.25,
  minLetterHeightPt: 0.25 * PT_PER_IN, // 18 pt (6.35 mm)
});

/**
 * Embroidery hoop areas and minimum artwork dimensions per apparel product.
 * Matches kb/Print kit ordering.md (polo left chest ~3.5–4 in; hat front panel 4–4.5 × 2–2.25 in).
 */
export const EMBROIDERY_AREAS = Object.freeze({
  polo: Object.freeze({
    id: "polo",
    label: "Polo shirt",
    placement: "left-chest",
    placementLabel: "Left chest",
    hoopWidthIn: 4.0,
    hoopHeightIn: 4.0,
    hoopWidthPt: 4.0 * PT_PER_IN, // 288 pt
    hoopHeightPt: 4.0 * PT_PER_IN, // 288 pt
    minWidthIn: Object.freeze({ horizontal: 2.5, vertical: 1.5, icon: 1.5, wordmark: 2.5 }),
    minHeightIn: 0.32,
    defaultWidthIn: Object.freeze({ horizontal: 3.5, vertical: 2.1, icon: 1.85, wordmark: 3.25 }),
  }),
  hat: Object.freeze({
    id: "hat",
    label: "Cap / Hat",
    placement: "front-panel",
    placementLabel: "Front panel",
    hoopWidthIn: 4.5,
    hoopHeightIn: 2.25,
    hoopWidthPt: 4.5 * PT_PER_IN, // 324 pt
    hoopHeightPt: 2.25 * PT_PER_IN, // 162 pt
    minWidthIn: Object.freeze({ horizontal: 2.25, vertical: 1.5, icon: 1.5, wordmark: 2.25 }),
    minHeightIn: 0.32,
    defaultWidthIn: Object.freeze({ horizontal: 4.0, vertical: 2.1, icon: 2.0, wordmark: 3.6 }),
  }),
});

/** Computes tight axis-aligned bounding box for a vector op's commands / geometry. */
function vectorOpBounds(op) {
  if (op.type === "rect") {
    return { x: op.x, y: op.y, w: op.w, h: op.h };
  }
  if (op.type === "line") {
    const minX = Math.min(op.x1, op.x2);
    const minY = Math.min(op.y1, op.y2);
    return { x: minX, y: minY, w: Math.abs(op.x2 - op.x1), h: Math.abs(op.y2 - op.y1) };
  }
  if (op.type === "path" && Array.isArray(op.commands) && op.commands.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const visit = (x, y) => {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };
    for (const c of op.commands) {
      if (c.type === "M" || c.type === "L") visit(c.x, c.y);
      else if (c.type === "C") {
        visit(c.x1, c.y1);
        visit(c.x2, c.y2);
        visit(c.x, c.y);
      }
    }
    if (Number.isFinite(minX)) {
      const pad = op.stroke && op.stroke !== "none" ? (op.strokeWidth ?? 0) / 2 : 0;
      return { x: minX - pad, y: minY - pad, w: maxX - minX + 2 * pad, h: maxY - minY + 2 * pad };
    }
  }
  return null;
}

/** Minimum Euclidean gap between two axis-aligned boxes (0 when touching or overlapping). */
function boxGap(a, b) {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.hypot(dx, dy);
}

/** Extracts flat colours, gradient/fade markers, and strokes from a raw SVG string. */
function inspectEmbroiderySvg(svg, artworkWidthPt) {
  const gradients = [];
  if (/<(?:linearGradient|radialGradient)\b/i.test(svg)) gradients.push("SVG gradient element");
  if (/\b(?:fill|stroke)\s*=\s*["']\s*url\(#/i.test(svg)) gradients.push("url(#...) paint reference");
  if (/<(?:filter|mask)\b/i.test(svg)) gradients.push("SVG filter or mask");
  for (const m of svg.matchAll(/\b(?:opacity|fill-opacity|stroke-opacity)\s*=\s*["']([^"']+)["']/gi)) {
    const val = parseFloat(m[1]);
    if (Number.isFinite(val) && val < 0.999) {
      gradients.push(`${m[0]} (opacity fade < 1)`);
    }
  }

  const colors = new Set();
  for (const m of svg.matchAll(/\b(?:fill|stroke)\s*=\s*["']\s*(#[0-9a-f]{3}|#[0-9a-f]{6})\s*["']/gi)) {
    colors.add(normalizeHex(m[1]));
  }

  // Scale SVG user units to physical points when checking stroke-width attributes.
  // If the SVG declares physical width (e.g. width="4.00in" or "101.6mm"), scale by physicalWidth / viewBox.w;
  // otherwise scale by artworkWidthPt / viewBox.w.
  let unitToPt = 1;
  const vbMatch = svg.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  if (vbMatch) {
    const parts = vbMatch[1].trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0) {
      const rootMatch = svg.match(/<svg\b[^>]*>/i);
      const wAttr = rootMatch?.[0].match(/\bwidth\s*=\s*["']([\d.]+)\s*(in|mm|pt)\s*["']/i);
      if (wAttr) {
        const val = parseFloat(wAttr[1]);
        const unit = wAttr[2].toLowerCase();
        const physicalW = unit === "in" ? val * PT_PER_IN : unit === "mm" ? (val * PT_PER_IN) / 25.4 : val;
        unitToPt = physicalW / parts[2];
      } else if (artworkWidthPt > 0) {
        unitToPt = artworkWidthPt / parts[2];
      }
    }
  }

  const strokeWidthsPt = [];
  for (const m of svg.matchAll(/<[^>]+stroke\s*=\s*["'](?!none["'])[^"']+["'][^>]*>/gi)) {
    const sw = m[0].match(/\bstroke-width\s*=\s*["']([^"']+)["']/i);
    if (sw) {
      const val = parseFloat(sw[1]);
      if (Number.isFinite(val)) strokeWidthsPt.push(val * unitToPt);
    }
  }

  return { gradients, colors: [...colors], strokeWidthsPt };
}

/**
 * Validates an embroidery variant against all technical and brand constraints.
 * Throws `PrintBrandRuleError` on:
 * - `EMBROIDERY_GRADIENT_FORBIDDEN`: gradients, `url(#...)`, filters, masks, or opacity fades < 1
 * - `EMBROIDERY_NO_COLORS` / `EMBROIDERY_TOO_MANY_COLORS`: outside 1–3 flat thread colours
 * - `EMBROIDERY_STROKE_TOO_THIN`: any stroke or minimum feature below 0.05 in (3.6 pt)
 * - `EMBROIDERY_GAP_TOO_NARROW`: any measured or specified gap below 0.04 in (2.88 pt)
 * - `EMBROIDERY_UNDERSIZED` / `EMBROIDERY_OVERSIZED`: outside polo/hat physical bounds
 * - `LOGO_RULE_VIOLATION`: thread colour fails 3:1 contrast against `garmentHex`
 */
export function assertEmbroideryRules(
  brand,
  {
    product = "polo",
    lockup = "horizontal",
    artworkWidthPt,
    artworkHeightPt,
    svg,
    ops,
    garmentHex,
    minStrokePt,
    minGapPt,
    gapBoxes,
  },
) {
  const area = Object.hasOwn(EMBROIDERY_AREAS, product) ? EMBROIDERY_AREAS[product] : undefined;
  if (!area) {
    throw new Error(`Unknown embroidery product ${JSON.stringify(product)} (use "polo" or "hat")`);
  }

  const label = `${brand?.name ?? "Brand"} ${product} embroidery`;

  // 1. Physical size bounds for polo left chest / hat front panel
  if (!Object.hasOwn(area.minWidthIn, lockup)) {
    throw new Error(
      `${label}: unsupported lockup ${JSON.stringify(lockup)} (available: ${Object.keys(area.minWidthIn).join(", ")})`,
    );
  }
  const minWidthIn = area.minWidthIn[lockup];
  const minWidthPt = minWidthIn * PT_PER_IN;
  const minHeightPt = area.minHeightIn * PT_PER_IN;

  if (typeof artworkWidthPt !== "number" || artworkWidthPt < minWidthPt - 1e-3) {
    throw new PrintBrandRuleError(
      "EMBROIDERY_UNDERSIZED",
      `${label}: width ${(artworkWidthPt / PT_PER_IN).toFixed(2)} in (${artworkWidthPt.toFixed(1)} pt) is below ${product} minimum ${minWidthIn.toFixed(2)} in (${minWidthPt.toFixed(1)} pt)`,
      { brand: brand?.slug, product, lockup, artworkWidthPt, minWidthPt, minWidthIn },
    );
  }
  if (typeof artworkHeightPt !== "number" || artworkHeightPt < minHeightPt - 1e-3) {
    throw new PrintBrandRuleError(
      "EMBROIDERY_UNDERSIZED",
      `${label}: height ${(artworkHeightPt / PT_PER_IN).toFixed(2)} in (${artworkHeightPt.toFixed(1)} pt) is below ${product} minimum ${area.minHeightIn.toFixed(2)} in (${minHeightPt.toFixed(1)} pt)`,
      { brand: brand?.slug, product, lockup, artworkHeightPt, minHeightPt, minHeightIn: area.minHeightIn },
    );
  }
  if (artworkWidthPt > area.hoopWidthPt + 1e-3 || artworkHeightPt > area.hoopHeightPt + 1e-3) {
    throw new PrintBrandRuleError(
      "EMBROIDERY_OVERSIZED",
      `${label}: ${(artworkWidthPt / PT_PER_IN).toFixed(2)} × ${(artworkHeightPt / PT_PER_IN).toFixed(2)} in exceeds ${product} hoop area ${area.hoopWidthIn} × ${area.hoopHeightIn} in`,
      { brand: brand?.slug, product, artworkWidthPt, artworkHeightPt, hoopWidthPt: area.hoopWidthPt, hoopHeightPt: area.hoopHeightPt },
    );
  }

  // 2. Gradients, motif fades, filters, masks, partial opacity
  const colors = new Set();
  const strokesPt = [];

  if (typeof svg === "string") {
    const inspected = inspectEmbroiderySvg(svg, artworkWidthPt);
    if (inspected.gradients.length > 0) {
      throw new PrintBrandRuleError(
        "EMBROIDERY_GRADIENT_FORBIDDEN",
        `${label}: embroidery must be flat with no gradients or fades (found: ${inspected.gradients.join(", ")})`,
        { brand: brand?.slug, product, gradients: inspected.gradients },
      );
    }
    for (const c of inspected.colors) colors.add(c);
    strokesPt.push(...inspected.strokeWidthsPt);
  }

  if (Array.isArray(ops)) {
    for (const op of ops) {
      if (typeof op.opacity === "number" && op.opacity < 0.999) {
        throw new PrintBrandRuleError(
          "EMBROIDERY_GRADIENT_FORBIDDEN",
          `${label}: partial opacity (${op.opacity}) is forbidden in embroidery`,
          { brand: brand?.slug, product, opacity: op.opacity },
        );
      }
      if (typeof op.fill === "string" && /url\(/i.test(op.fill)) {
        throw new PrintBrandRuleError(
          "EMBROIDERY_GRADIENT_FORBIDDEN",
          `${label}: gradient fill ${op.fill} is forbidden in embroidery`,
          { brand: brand?.slug, product, fill: op.fill },
        );
      }
      if (typeof op.stroke === "string" && /url\(/i.test(op.stroke)) {
        throw new PrintBrandRuleError(
          "EMBROIDERY_GRADIENT_FORBIDDEN",
          `${label}: gradient stroke ${op.stroke} is forbidden in embroidery`,
          { brand: brand?.slug, product, stroke: op.stroke },
        );
      }
      if (op.fill && op.fill !== "none") colors.add(normalizeHex(op.fill));
      if (op.stroke && op.stroke !== "none") {
        colors.add(normalizeHex(op.stroke));
        if (typeof op.strokeWidth === "number") strokesPt.push(op.strokeWidth);
      }
      // Catch thin filled primitive bars (e.g. hairline <rect> dividers) under minimum stitch width.
      if (op.type === "rect" && op.fill && op.fill !== "none") {
        const thin = Math.min(op.w, op.h);
        if (thin < EMBROIDERY_RULES.minLineWidthPt - 1e-3) {
          strokesPt.push(thin);
        }
      }
    }
  }

  // 3. Colour count (1–3 flat thread colours)
  const colorList = [...colors];
  if (colorList.length < EMBROIDERY_RULES.minColors) {
    throw new PrintBrandRuleError(
      "EMBROIDERY_NO_COLORS",
      `${label}: embroidery artwork must contain at least 1 flat thread colour`,
      { brand: brand?.slug, product, colors: colorList },
    );
  }
  if (colorList.length > EMBROIDERY_RULES.maxColors) {
    throw new PrintBrandRuleError(
      "EMBROIDERY_TOO_MANY_COLORS",
      `${label}: uses ${colorList.length} colours (${colorList.join(", ")}); embroidery allows at most ${EMBROIDERY_RULES.maxColors} thread colours`,
      { brand: brand?.slug, product, colors: colorList, maxColors: EMBROIDERY_RULES.maxColors },
    );
  }

  // 4. Minimum stroke / line width (0.05 in = 3.6 pt)
  if (typeof minStrokePt === "number") strokesPt.push(minStrokePt);
  for (const sw of strokesPt) {
    if (sw < EMBROIDERY_RULES.minLineWidthPt - 1e-3) {
      throw new PrintBrandRuleError(
        "EMBROIDERY_STROKE_TOO_THIN",
        `${label}: stroke width ${(sw / PT_PER_IN).toFixed(3)} in (${sw.toFixed(2)} pt) is below minimum ${EMBROIDERY_RULES.minLineWidthIn} in (${EMBROIDERY_RULES.minLineWidthPt.toFixed(1)} pt)`,
        { brand: brand?.slug, product, strokePt: sw, minLineWidthPt: EMBROIDERY_RULES.minLineWidthPt },
      );
    }
  }

  // 5. Minimum gap width (0.04 in = 2.88 pt)
  if (typeof minGapPt === "number" && minGapPt < EMBROIDERY_RULES.minGapWidthPt - 1e-3) {
    throw new PrintBrandRuleError(
      "EMBROIDERY_GAP_TOO_NARROW",
      `${label}: gap width ${(minGapPt / PT_PER_IN).toFixed(3)} in (${minGapPt.toFixed(2)} pt) is below minimum ${EMBROIDERY_RULES.minGapWidthIn} in (${EMBROIDERY_RULES.minGapWidthPt.toFixed(2)} pt)`,
      { brand: brand?.slug, product, gapPt: minGapPt, minGapWidthPt: EMBROIDERY_RULES.minGapWidthPt },
    );
  }

  if (Array.isArray(gapBoxes) && gapBoxes.length >= 2) {
    for (let i = 0; i < gapBoxes.length; i++) {
      for (let j = i + 1; j < gapBoxes.length; j++) {
        const g = boxGap(gapBoxes[i], gapBoxes[j]);
        if (g > 1e-3 && g < EMBROIDERY_RULES.minGapWidthPt - 1e-3) {
          throw new PrintBrandRuleError(
            "EMBROIDERY_GAP_TOO_NARROW",
            `${label}: gap ${(g / PT_PER_IN).toFixed(3)} in (${g.toFixed(2)} pt) between "${gapBoxes[i].label ?? `part ${i + 1}`}" and "${gapBoxes[j].label ?? `part ${j + 1}`}" is below minimum ${EMBROIDERY_RULES.minGapWidthIn} in (${EMBROIDERY_RULES.minGapWidthPt.toFixed(2)} pt)`,
            { brand: brand?.slug, product, gapPt: g, minGapWidthPt: EMBROIDERY_RULES.minGapWidthPt },
          );
        }
      }
    }
  } else if (Array.isArray(ops) && ops.length >= 2) {
    // Check explicit gap between distinct non-overlapping top-level vector groups when shapes have disjoint boxes.
    const boxes = ops
      .filter((op) => op.checkGap)
      .map((op) => vectorOpBounds(op))
      .filter(Boolean);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const g = boxGap(boxes[i], boxes[j]);
        if (g > 1e-3 && g < EMBROIDERY_RULES.minGapWidthPt - 1e-3) {
          throw new PrintBrandRuleError(
            "EMBROIDERY_GAP_TOO_NARROW",
            `${label}: element gap ${(g / PT_PER_IN).toFixed(3)} in (${g.toFixed(2)} pt) is below minimum ${EMBROIDERY_RULES.minGapWidthIn} in (${EMBROIDERY_RULES.minGapWidthPt.toFixed(2)} pt)`,
            { brand: brand?.slug, product, gapPt: g, minGapWidthPt: EMBROIDERY_RULES.minGapWidthPt },
          );
        }
      }
    }
  }

  // 6. Thread-to-garment contrast (3:1 minimum logo legibility)
  if (garmentHex) {
    const bg = normalizeHex(garmentHex);
    for (const fg of colorList) {
      const ratio = contrast(fg, bg);
      if (ratio < PRINT_CONTRAST.logo) {
        throw new PrintBrandRuleError(
          "LOGO_RULE_VIOLATION",
          `${label}: thread colour ${fg} on garment ${bg} fails ${PRINT_CONTRAST.logo}:1 contrast (${ratio.toFixed(2)}:1)`,
          { brand: brand?.slug, product, fg, bg, ratio, min: PRINT_CONTRAST.logo },
        );
      }
    }
  }

  return { colors: colorList };
}

// ---------------------------------------------------------------- Die-cut sticker validation rules

/**
 * Enforces that a die-cut sticker has a valid closed cut-contour path offset strictly outside every foreground
 * artwork point by at least `minOffsetPt`.
 */
export function assertCutContour(brand, { cutCommands, artworkPoints, minOffsetPt = 4.5 }) {
  if (!Array.isArray(cutCommands) || cutCommands.length < 3) {
    throw new PrintBrandRuleError(
      "CUT_CONTOUR_BREACH",
      `${brand.name}: sticker is missing a closed CutContour vector path`,
      { brand: brand.slug },
    );
  }
  const hasClose = cutCommands.some((c) => c.type === "Z");
  if (!hasClose) {
    throw new PrintBrandRuleError(
      "CUT_CONTOUR_BREACH",
      `${brand.name}: CutContour path must be closed (ending with Z)`,
      { brand: brand.slug },
    );
  }
  if (!Array.isArray(artworkPoints) || artworkPoints.length === 0) {
    throw new PrintBrandRuleError(
      "CUT_CONTOUR_BREACH",
      `${brand.name}: sticker has no measurable foreground artwork inside CutContour`,
      { brand: brand.slug },
    );
  }
  const clearance = measureCutContourClearance(artworkPoints, cutCommands);
  // Allow 0.2 pt tolerance for dense polygon approximation of cubic Bezier curves.
  if (!clearance.allInside || clearance.minClearancePt < minOffsetPt - 0.2) {
    throw new PrintBrandRuleError(
      "CUT_CONTOUR_BREACH",
      `${brand.name}: CutContour clearance ${clearance.minClearancePt.toFixed(2)} pt is below required ${minOffsetPt.toFixed(2)} pt (${clearance.outsideCount} artwork points outside cut path)`,
      {
        brand: brand.slug,
        minClearancePt: clearance.minClearancePt,
        minOffsetPt,
        outsideCount: clearance.outsideCount,
      },
    );
  }
  return clearance;
}

/**
 * Runs the full brand-rule and die-cut validation suite on a sticker specification:
 * approved solid-ground colourway, logoRules/contrast, closed CutContour offset strictly outside all artwork,
 * minimum logo width, and logo clear space against both the cut contour and surrounding elements.
 */
export function assertStickerBrandRules(brand, spec) {
  const cw = assertApprovedColourway(brand, spec.colourway, { requireGround: true });
  const groundHex = spec.groundHex ?? cw.groundHex;
  const markHex = spec.markHex ?? cw.markHex;
  const wordHex = spec.wordHex ?? cw.wordHex;

  assertLogoAndColorRules(brand, {
    groundHex,
    markHex,
    wordHex,
    textColors: spec.textColors ?? [],
  });

  const clearance = assertCutContour(brand, {
    cutCommands: spec.cutCommands,
    artworkPoints: spec.artworkPoints,
    minOffsetPt: spec.minOffsetPt ?? 4.5,
  });

  for (const logo of spec.logos ?? []) {
    const lockup = logo.lockup ?? "horizontal";
    assertMinLogoWidth(brand, lockup, logo.box.w);
    const clearPt = assertClearSpace(brand, {
      lockup,
      logoBox: logo.box,
      trimBox: clearance.contourBbox,
      obstacles: logo.obstacles ?? [],
    });
    if (Array.isArray(logo.points) && logo.points.length > 0) {
      const logoClearance = measureCutContourClearance(logo.points, spec.cutCommands);
      if (!logoClearance.allInside || logoClearance.minClearancePt < clearPt - 0.25) {
        throw new PrintBrandRuleError(
          "CLEAR_SPACE_BREACH",
          `${brand.name}: ${lockup} logo sits ${logoClearance.minClearancePt.toFixed(2)} pt from CutContour (requires ${clearPt.toFixed(2)} pt clear space)`,
          {
            brand: brand.slug,
            lockup,
            minClearancePt: logoClearance.minClearancePt,
            clearPt,
          },
        );
      }
    }
  }

  return clearance;
}

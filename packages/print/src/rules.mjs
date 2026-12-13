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
  const rulePx = brand?.rules?.minWidth?.[lockup];
  const fallbackPx = brand?.slug === "angle" ? MIN_WIDTH[lockup] : undefined;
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

// Colour math and CMYK separation for @angleos/print.
// Runs in Node and browsers. Angle's calibrated CMYK values derive from @angleos/brand's palette hexes;
// arbitrary client brand hexes convert through a 280% total-area-coverage (TAC) GCR sRGB-to-CMYK transform.
import { contrast, luminance, palette as anglePalette, rgb } from "@angleos/brand";

export { contrast, luminance, rgb };

/**
 * Calibrated 4-colour process CMYK overrides for Angle's palette (SWOP / GRACoL coated, TAC <= 280%).
 * Pear (#E3EF26) is out of the standard CMYK gamut: C14 M0 Y92 K0 keeps the yellow-green channel clean
 * (zero magenta, zero black) so it doesn't muddy; Pantone 387 C / 388 C is the spot-ink match.
 */
export const CALIBRATED_CMYK = Object.freeze({
  [anglePalette.night.hex]: Object.freeze([0.75, 0.55, 0.6, 0.9]), // 280% TAC deep forest obsidian rich black
  [anglePalette.pear.hex]: Object.freeze([0.14, 0.0, 0.92, 0.0]), // clean process chartreuse (spot: Pantone 387 C)
  [anglePalette.castleton.hex]: Object.freeze([0.85, 0.3, 0.75, 0.35]), // deep forest green (spot: Pantone 343 C)
  [anglePalette.jet.hex]: Object.freeze([0.2, 0.15, 0.15, 0.82]), // neutral dark charcoal
  [anglePalette.silver.hex]: Object.freeze([0.0, 0.0, 0.0, 0.22]), // clean cool grey
  [anglePalette.white.hex]: Object.freeze([0.0, 0.0, 0.0, 0.0]), // paper knock-out
});

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Normalizes #rgb or #rrggbb to uppercase #RRGGBB. */
export function normalizeHex(raw) {
  if (typeof raw !== "string") throw new Error(`Expected hex colour string, got ${typeof raw}`);
  const s = raw.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase();
  }
  throw new Error(`Invalid hex colour: ${JSON.stringify(raw)}`);
}

/** Converts #RRGGBB to normalized [r, g, b] in 0..1. */
export function hexToRgbUnit(hex) {
  const [r, g, b] = rgb(normalizeHex(hex));
  return [r / 255, g / 255, b / 255];
}

/** Formats [r, g, b] (0..255) as #RRGGBB. */
export function rgbToHex([r, g, b]) {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

/** Mixes hex `a` into hex `b` by factor `t` (0 = a, 1 = b) in sRGB space. Used for pre-blended RIP-safe fades. */
export function mixHex(a, b, t) {
  const ra = rgb(normalizeHex(a));
  const rb = rgb(normalizeHex(b));
  const f = clamp01(t);
  return rgbToHex([
    ra[0] + (rb[0] - ra[0]) * f,
    ra[1] + (rb[1] - ra[1]) * f,
    ra[2] + (rb[2] - ra[2]) * f,
  ]);
}

/**
 * Converts #RRGGBB to DeviceCMYK [c, m, y, k] in 0..1.
 * Uses calibrated overrides for Angle's palette and a TAC-capped (<= 280%) GCR transform for arbitrary colours.
 */
export function hexToCmyk(hex) {
  const norm = normalizeHex(hex);
  if (Object.hasOwn(CALIBRATED_CMYK, norm)) {
    return [...CALIBRATED_CMYK[norm]];
  }
  const [r, g, b] = hexToRgbUnit(norm);
  if (r === 1 && g === 1 && b === 1) return [0, 0, 0, 0];
  if (r === 0 && g === 0 && b === 0) return [0.6, 0.5, 0.5, 0.95];

  const kRaw = 1 - Math.max(r, g, b);
  const denom = 1 - kRaw;
  let c = denom > 0 ? (1 - r - kRaw) / denom : 0;
  let m = denom > 0 ? (1 - g - kRaw) / denom : 0;
  let y = denom > 0 ? (1 - b - kRaw) / denom : 0;
  let k = kRaw;

  // For very dark tones, apply mild under-colour addition and cap Total Area Coverage at 280% (2.80)
  // so commercial offset/digital presses don't over-ink or scuff.
  const maxTac = 2.8;
  const tac = c + m + y + k;
  if (tac > maxTac) {
    const excess = tac - maxTac;
    const cmy = c + m + y;
    if (cmy > 0) {
      const scale = Math.max(0, (cmy - excess) / cmy);
      c *= scale;
      m *= scale;
      y *= scale;
    }
  }
  return [clamp01(c), clamp01(m), clamp01(y), clamp01(k)];
}

/** Whether a ground hex should be treated as dark (luminance < 0.25). */
export function isDarkHex(hex) {
  return luminance(normalizeHex(hex)) < 0.25;
}

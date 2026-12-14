// The Angle Games logo, drawn from Angle's own marks. The icon and the ANGLE wordmark are @angleos/brand's paths,
// placed exactly as its horizontal and vertical lockups place them (never redrawn, re-spaced or recoloured outside
// a colourway). What Angle Games adds is small: a twinkle in the empty corner above the icon's left wing, and the
// word "games" in Nunito SemiBold, a rounded humanist sans, lowercase and upright. (The Fraunces serif was dropped on
// 2026-12-10 at Colton's request, and Geist was then rejected the same day as too masculine; Nunito is the in-between.) The
// icon's two angled forms already read as a pair of wings.
import { ICON, WORD, n } from "../../../lib/index.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { loadFont, layout, xHeight } from "./text.mjs";
import { colourways, color } from "./palette.mjs";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.."); // packages/brand
// Geist ships inside @angleos/brand; the logo only outlines it, so no font file is copied.
const geist = path.join(root, "fonts/geist");
export const fontPath = {
  regular: path.join(geist, "Geist-Regular.ttf"),
  medium: path.join(geist, "Geist-Medium.ttf"),
  semibold: path.join(geist, "Geist-SemiBold.ttf"),
  bold: path.join(geist, "Geist-Bold.ttf"),
  nunitoSemibold: path.join(root, "fonts/nunito/Nunito-SemiBold.ttf"),
  nunitoBold: path.join(root, "fonts/nunito/Nunito-Bold.ttf"),
};

// ---------------------------------------------------------------- shapes

/** A four-point twinkle with softly curved sides, centred on (cx, cy), `r` from centre to tip. */
export function sparkle(cx, cy, r, fill, extra = "") {
  const k = r * 0.2;
  const d = `M${n(cx)} ${n(cy - r)}Q${n(cx + k)} ${n(cy - k)} ${n(cx + r)} ${n(cy)}Q${n(cx + k)} ${n(cy + k)} ${n(cx)} ${n(cy + r)}` +
    `Q${n(cx - k)} ${n(cy + k)} ${n(cx - r)} ${n(cy)}Q${n(cx - k)} ${n(cy - k)} ${n(cx)} ${n(cy - r)}Z`;
  // A hairline stroke in the fill colour rounds the tips; it adds no outline of another colour.
  return `<path ${extra}fill="${fill}" stroke="${fill}" stroke-width="${n(r * 0.07)}" stroke-linejoin="round" d="${d}"/>`;
}

/** A petal: a soft pointed leaf, `len` tip to tip, centred on (cx, cy), turned `deg` degrees. */
export function petal(cx, cy, len, deg, fill, extra = "") {
  const h = len / 2;
  const w = len * 0.34;
  const d = `M0 ${n(-h)}C${n(w * 1.5)} ${n(-h * 0.45)} ${n(w * 1.3)} ${n(h * 0.55)} 0 ${n(h)}C${n(-w * 1.3)} ${n(h * 0.55)} ${n(-w * 1.5)} ${n(-h * 0.45)} 0 ${n(-h)}Z`;
  return `<path ${extra}fill="${fill}" transform="translate(${n(cx)} ${n(cy)}) rotate(${n(deg)})" d="${d}"/>`;
}

// ---------------------------------------------------------------- approved alternate marks
// Colton (owner) allowed variations of the Angle mark for Angle Games only, 2026-12-10. The primary mark is variant 0:
// Angle's icon unchanged, plus the twinkle. Variants 1-3 are approved alternates, each drawn from Angle's own icon
// paths in its own coordinates (origin at the icon box's top-left), with the same twinkle in the same corner.
import { ICON_PATHS } from "../../../lib/index.js";

const iconAt = (dx = 0, dy = 0) => `translate(${n(-ICON.x + dx)} ${n(-ICON.y + dy)})`;
const iconPaths = ICON_PATHS.map((d) => `<path d="${d}"/>`).join("");
// The icon's path holds both angled forms; the second subpath ("M 64.47...") is the right triangle.
const splitAt = ICON_PATHS[0].indexOf("M 64.4");
const LEFT_D = ICON_PATHS[0].slice(0, splitAt).trim();
const RIGHT_D = ICON_PATHS[0].slice(splitAt).trim();
const twinkle = (spark) => sparkle(TWINKLE.cx, TWINKLE.cy, TWINKLE.r, spark);
let gradSeq = 0;

/** Draws alternate mark `variant` (1, 2 or 3), its top-left at (x, y), scaled by s. */
export function altMark(variant, x, y, s, cw) {
  const g = (body) => `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">${body}</g>`;
  if (variant === 1) {
    // rounded-stroke outline of both forms
    return g(`<g transform="${iconAt()}" fill="none" stroke="${cw.mark}" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round">${iconPaths}</g>` + twinkle(cw.spark));
  }
  if (variant === 2) {
    // the left wing outlined, the right triangle filled as the accent piece
    return g(`<g transform="${iconAt()}"><path d="${LEFT_D}" fill="none" stroke="${cw.mark}" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round"/><path d="${RIGHT_D}" fill="${cw.mark}"/></g>` + twinkle(cw.spark));
  }
  if (variant === 3) {
    // two-tone: left wing in the mark colour, right triangle in lilac, each with a soft top-to-bottom gradient
    const id = `agtt${++gradSeq}`;
    const lilac = cw.alt ?? cw.spark, lilacTop = cw.alt2 ?? lilac, markTop = cw.mark2 ?? cw.mark;
    return g(`<defs><linearGradient id="${id}a" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="${markTop}"/><stop offset="1" stop-color="${cw.mark}"/></linearGradient>` +
      `<linearGradient id="${id}b" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${lilacTop}"/><stop offset="1" stop-color="${lilac}"/></linearGradient></defs>` +
      `<g transform="${iconAt()}"><path d="${LEFT_D}" fill="url(#${id}a)"/><path d="${RIGHT_D}" fill="url(#${id}b)"/></g>` + twinkle(cw.spark));
  }
  throw new Error(`unknown alternate mark ${variant}`);
}

// ---------------------------------------------------------------- the lockups

// The twinkle sits in the icon's own box, in its empty top-left corner, clear of the left wing's slanted edge.
export const TWINKLE = { cx: 3.6, cy: 3.3, r: 3.0 };

const paint = (fill) => `fill="${fill}"`;
const part = (p, x, y, s, fill) =>
  `<g ${paint(fill)} transform="translate(${n(x)} ${n(y)}) scale(${n(s)}) translate(${n(-p.x)} ${n(-p.y)})">` +
  p.d.map((d) => `<path d="${d}"/>`).join("") + "</g>";

/** The icon with its twinkle, its top-left corner at (x, y), scaled by s. */
let capture = null; // when set, mark() records where it drew, so a lockup can be redrawn with an alternate mark
export function mark(x, y, s, fill, spark) {
  if (capture) capture.push({ x, y, s });
  return part(ICON, x, y, s, fill) +
    `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">${sparkle(TWINKLE.cx, TWINKLE.cy, TWINKLE.r, spark)}</g>`;
}

// "games" placement, chosen from the placement comparison (sizes 0.9/1.0/1.1x, gaps 0.3/0.45/0.6 cap,
// baseline vs optical centre, stacked centred vs offset). All sizes are shares of ANGLE's cap height (WORD.h).
const GAMES_FONT = fontPath.nunitoSemibold;
export const GAMES_SIZE = 1.0; // "games" x-height = ANGLE's cap height: 0.9 looks timid, 1.1 starts to compete with ANGLE
export const GAMES_TRACKING = 0; // em; Nunito's own spacing
export const GAMES_GAP = 0.45; // horizontal: ANGLE's right edge to the "g"; 0.3 crowds, 0.6 starts to read as two words
export const GAMES_ALIGN = "baseline"; // "games" sits on ANGLE's baseline; optical centring lifts it and looks unsettled
export const STACKED_GAMES_GAP = 0.45; // stacked: ANGLE's baseline to the top of "games"
export const STACKED_GAMES_OFFSET = 0; // stacked: "games" centred under ANGLE; an offset looks arbitrary

function games(x, baseline, fill) {
  const font = loadFont(GAMES_FONT);
  const size = (WORD.h * GAMES_SIZE) / (xHeight(font) / font.unitsPerEm);
  const probe = layout(font, "games", 0, baseline, size, { spacing: GAMES_TRACKING });
  const l = layout(font, "games", x - probe.bbox.x1, baseline, size, { spacing: GAMES_TRACKING }); // x is the ink's left edge
  return { ...l, svg: `<path fill="${fill}" d="${l.d}"/>` };
}

const gamesMetrics = games(0, 0, "#000");
const descender = gamesMetrics.bbox.y2; // below the baseline
const gamesTop = -gamesMetrics.bbox.y1; // above the baseline (x-height)

/**
 * The three lockups, each drawn into a box from (0, 0) to (w, h) in mark units, in a colourway's colours:
 * `horizontal` (default), `vertical` (stacked, centred) and `mark` (the icon and twinkle alone).
 */
export const lockups = {
  horizontal: (() => {
    const wordX = WORD.x - ICON.x;
    const wordY = WORD.y - ICON.y;
    const baseline = wordY + WORD.h; // ANGLE's baseline is also the icon's bottom edge
    const gx = wordX + WORD.w + GAMES_GAP * WORD.h;
    const g = games(gx, baseline, "#000");
    return {
      w: g.bbox.x2,
      h: baseline + descender,
      draw: (cw) =>
        mark(0, 0, 1, cw.mark, cw.spark) + part(WORD, wordX, wordY, 1, cw.word) + games(gx, baseline, cw.games).svg,
    };
  })(),
  vertical: (() => {
    const s = 1.12;
    const gap = 4.8;
    const w = Math.max(ICON.w * s, WORD.w);
    const wordTop = ICON.h * s + gap;
    const wordBottom = wordTop + WORD.h;
    const baseline = wordBottom + STACKED_GAMES_GAP * WORD.h + gamesTop;
    const g0 = games(0, baseline, "#000");
    const gx = (w - (g0.bbox.x2 - g0.bbox.x1)) / 2 + STACKED_GAMES_OFFSET * WORD.h;
    return {
      w,
      h: baseline + descender,
      draw: (cw) =>
        mark((w - ICON.w * s) / 2, 0, s, cw.mark, cw.spark) + part(WORD, (w - WORD.w) / 2, wordTop, 1, cw.word) +
        games(gx, baseline, cw.games).svg,
    };
  })(),
  mark: {
    w: ICON.w, h: ICON.h,
    draw: (cw) => mark(0, 0, 1, cw.mark, cw.spark),
  },
};

/** Resolves a colourway's colour references to hex. `ground` is null for the mono ones. */
const ALT_TONES = Object.fromEntries(Object.entries({
  dusk: ["petal-200", "lilac-400", "lilac-200"],
  cream: ["petal-400", "lilac-600", "lilac-400"],
  fern: ["petal-100", "lilac-300", "lilac-100"],
  blush: ["petal-500", "lilac-700", "lilac-500"],
}).map(([k, [m2, a, a2]]) => [k, { mark2: color(m2), alt: color(a), alt2: color(a2) }]));

export function resolve(name) {
  const cw = colourways[name];
  return {
    ground: cw.ground ? color(cw.ground) : null,
    mark: color(cw.mark), word: color(cw.word), games: color(cw.games), spark: color(cw.spark),
    // two-tone alternate (variant 3): a lighter tint of the mark, and lilac for the right triangle
    ...(ALT_TONES[name] ?? {}),
  };
}

/** Places a lockup with its centre at (cx, cy), `width` wide. */
export function place(name, cw, { cx, cy, width }) {
  const l = lockups[name];
  const s = width / l.w;
  return `<g transform="translate(${n(cx - width / 2)} ${n(cy - (l.h * s) / 2)}) scale(${n(s)})">${l.draw(cw)}</g>`;
}
export const heightAt = (name, width) => (lockups[name].h * width) / lockups[name].w;

/** Clear space around any lockup: the wordmark's cap height, as in Angle's own rules. */
export const CLEAR = WORD.h;
export const MIN_WIDTH = { horizontal: 112, vertical: 64, mark: 16 };

/** A complete SVG document. */
export function doc(W, H, body, title = "Angle Games") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(W)} ${n(H)}" width="${n(W)}" height="${n(H)}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`;
}

/** A lockup (`horizontal`, `vertical` or `mark`) drawn with approved alternate mark `variant` (1-3). */
export function altLockup(variant, kind, cw) {
  capture = [];
  let body = lockups[kind].draw(cw);
  const spots = capture;
  capture = null;
  if (spots.length !== 1) throw new Error(`expected one mark in ${kind}, found ${spots.length}`);
  const { x, y, s } = spots[0];
  const primary = mark(x, y, s, cw.mark, cw.spark);
  if (!body.includes(primary)) throw new Error("primary mark not found in lockup");
  return body.replace(primary, altMark(variant, x, y, s, cw));
}

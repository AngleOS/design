// Pure-JS Angle Games SVG marks and petals for @angleos/brand/og (Edge, Node and browsers; no Node APIs or fontkit).
// The icon and ANGLE wordmark come verbatim from lib/brand.js; "games" is the outlined Nunito SemiBold path at
// baseline (0, 0) with ink left edge x = 0, matching src/angle-games/logo.mjs (verified by tests/angle-games.test.mjs).
import { ICON, WORD, n, palette } from "./brand.js";
import { color, colourways } from "./angle-games.js";

const esc = (v) => String(v).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]);

/** Outlined "games" in Nunito SemiBold at x-height = WORD.h, ink left edge x = 0, baseline y = 0. */
export const GAMES_WORD = {
  w: 45.78842561983471,
  top: 7.753610743801653,
  descender: 2.9485561983471076,
  d: "M3.9 2.95Q3.06 2.95 2.27 2.78Q1.48 2.61 0.84 2.22Q0.61 2.09 0.53 1.91Q0.45 1.73 0.49 1.54Q0.53 1.36 0.66 1.22Q0.78 1.08 0.96 1.03Q1.14 0.98 1.34 1.09Q2.03 1.47 2.64 1.6Q3.26 1.73 3.79 1.73Q4.88 1.73 5.43 1.18Q5.98 0.62 5.98 -0.45L5.98 -2.04L6.12 -2.04Q5.88 -1.19 5.13 -0.69Q4.38 -0.19 3.4 -0.19Q2.37 -0.19 1.61 -0.66Q0.84 -1.14 0.42 -1.99Q0 -2.84 0 -3.98Q0 -4.84 0.24 -5.52Q0.48 -6.21 0.93 -6.71Q1.37 -7.21 2 -7.48Q2.64 -7.75 3.4 -7.75Q4.4 -7.75 5.14 -7.25Q5.88 -6.76 6.1 -5.9L5.94 -5.63L5.94 -6.93Q5.94 -7.32 6.15 -7.52Q6.37 -7.72 6.72 -7.72Q7.1 -7.72 7.3 -7.52Q7.5 -7.32 7.5 -6.93L7.5 -0.64Q7.5 1.14 6.58 2.04Q5.66 2.95 3.9 2.95ZM3.78 -1.42Q4.46 -1.42 4.95 -1.73Q5.43 -2.04 5.69 -2.62Q5.96 -3.2 5.96 -3.98Q5.96 -5.15 5.37 -5.83Q4.79 -6.52 3.78 -6.52Q3.1 -6.52 2.62 -6.21Q2.14 -5.9 1.86 -5.33Q1.59 -4.76 1.59 -3.98Q1.59 -2.79 2.18 -2.11Q2.78 -1.42 3.78 -1.42ZM12.15 0.14Q11.36 0.14 10.73 -0.17Q10.09 -0.48 9.73 -1.01Q9.38 -1.54 9.38 -2.22Q9.38 -3.06 9.81 -3.55Q10.23 -4.04 11.22 -4.25Q12.22 -4.46 13.9 -4.46L14.63 -4.46L14.63 -3.49L13.92 -3.49Q12.79 -3.49 12.14 -3.39Q11.48 -3.28 11.21 -3.02Q10.94 -2.76 10.94 -2.31Q10.94 -1.72 11.34 -1.35Q11.75 -0.98 12.47 -0.98Q13.04 -0.98 13.48 -1.26Q13.92 -1.53 14.17 -2Q14.43 -2.46 14.43 -3.07L14.43 -4.87Q14.43 -5.76 14.06 -6.15Q13.68 -6.54 12.82 -6.54Q12.32 -6.54 11.79 -6.41Q11.25 -6.29 10.67 -5.99Q10.41 -5.87 10.22 -5.91Q10.03 -5.96 9.92 -6.12Q9.81 -6.29 9.81 -6.48Q9.8 -6.68 9.9 -6.86Q10 -7.05 10.25 -7.15Q10.94 -7.47 11.61 -7.61Q12.28 -7.75 12.87 -7.75Q13.92 -7.75 14.59 -7.43Q15.27 -7.1 15.6 -6.43Q15.93 -5.76 15.93 -4.7L15.93 -0.69Q15.93 -0.31 15.74 -0.1Q15.55 0.11 15.2 0.11Q14.85 0.11 14.65 -0.1Q14.45 -0.31 14.45 -0.69L14.45 -1.7L14.59 -1.7Q14.46 -1.12 14.13 -0.71Q13.79 -0.3 13.29 -0.08Q12.79 0.14 12.15 0.14ZM18.91 0.11Q18.53 0.11 18.33 -0.1Q18.13 -0.31 18.13 -0.69L18.13 -6.93Q18.13 -7.32 18.33 -7.52Q18.53 -7.72 18.89 -7.72Q19.27 -7.72 19.46 -7.52Q19.66 -7.32 19.66 -6.93L19.66 -5.65L19.49 -5.99Q19.8 -6.82 20.45 -7.29Q21.11 -7.75 22.03 -7.75Q22.98 -7.75 23.57 -7.3Q24.17 -6.85 24.38 -5.91L24.17 -5.91Q24.46 -6.77 25.18 -7.26Q25.9 -7.75 26.85 -7.75Q27.72 -7.75 28.28 -7.42Q28.85 -7.08 29.13 -6.4Q29.41 -5.73 29.41 -4.7L29.41 -0.69Q29.41 -0.31 29.2 -0.1Q28.99 0.11 28.61 0.11Q28.24 0.11 28.03 -0.1Q27.83 -0.31 27.83 -0.69L27.83 -4.62Q27.83 -5.59 27.5 -6.04Q27.16 -6.49 26.4 -6.49Q25.54 -6.49 25.04 -5.9Q24.54 -5.3 24.54 -4.26L24.54 -0.69Q24.54 -0.31 24.34 -0.1Q24.13 0.11 23.76 0.11Q23.39 0.11 23.18 -0.1Q22.96 -0.31 22.96 -0.69L22.96 -4.62Q22.96 -5.59 22.64 -6.04Q22.31 -6.49 21.54 -6.49Q20.69 -6.49 20.2 -5.9Q19.7 -5.3 19.7 -4.26L19.7 -0.69Q19.7 0.11 18.91 0.11ZM35.18 0.14Q33.93 0.14 33.03 -0.34Q32.14 -0.81 31.65 -1.69Q31.15 -2.57 31.15 -3.79Q31.15 -4.98 31.64 -5.87Q32.12 -6.76 32.96 -7.25Q33.81 -7.75 34.88 -7.75Q35.68 -7.75 36.3 -7.5Q36.93 -7.24 37.37 -6.75Q37.82 -6.26 38.04 -5.55Q38.27 -4.85 38.27 -3.98Q38.27 -3.71 38.11 -3.58Q37.96 -3.45 37.64 -3.45L32.4 -3.45L32.4 -4.42L37.21 -4.42L36.94 -4.2Q36.94 -4.98 36.72 -5.52Q36.49 -6.07 36.05 -6.36Q35.6 -6.65 34.95 -6.65Q34.21 -6.65 33.71 -6.3Q33.2 -5.96 32.93 -5.35Q32.67 -4.74 32.67 -3.93L32.67 -3.84Q32.67 -2.46 33.32 -1.77Q33.96 -1.08 35.2 -1.08Q35.66 -1.08 36.19 -1.2Q36.71 -1.33 37.18 -1.62Q37.44 -1.78 37.65 -1.76Q37.86 -1.75 38 -1.62Q38.13 -1.5 38.16 -1.31Q38.19 -1.12 38.1 -0.93Q38 -0.73 37.77 -0.58Q37.24 -0.22 36.54 -0.04Q35.84 0.14 35.18 0.14ZM42.65 0.14Q41.97 0.14 41.24 -0.02Q40.52 -0.17 39.91 -0.55Q39.7 -0.69 39.63 -0.86Q39.55 -1.03 39.57 -1.21Q39.59 -1.39 39.71 -1.52Q39.83 -1.65 40.01 -1.68Q40.19 -1.72 40.39 -1.61Q41 -1.26 41.56 -1.13Q42.12 -1 42.67 -1Q43.5 -1 43.92 -1.29Q44.34 -1.59 44.34 -2.09Q44.34 -2.5 44.06 -2.72Q43.78 -2.95 43.21 -3.07L41.73 -3.37Q40.76 -3.57 40.27 -4.09Q39.77 -4.6 39.77 -5.4Q39.77 -6.12 40.16 -6.65Q40.55 -7.18 41.25 -7.46Q41.95 -7.75 42.87 -7.75Q43.56 -7.75 44.17 -7.58Q44.77 -7.41 45.29 -7.07Q45.49 -6.96 45.55 -6.78Q45.62 -6.6 45.58 -6.43Q45.54 -6.26 45.41 -6.12Q45.29 -5.99 45.11 -5.97Q44.93 -5.94 44.71 -6.05Q44.24 -6.35 43.78 -6.47Q43.32 -6.6 42.87 -6.6Q42.04 -6.6 41.63 -6.29Q41.22 -5.99 41.22 -5.48Q41.22 -5.09 41.47 -4.84Q41.72 -4.59 42.25 -4.48L43.73 -4.18Q44.74 -3.98 45.27 -3.49Q45.79 -3.01 45.79 -2.18Q45.79 -1.11 44.93 -0.48Q44.07 0.14 42.65 0.14Z",
};

const TWINKLE = { cx: 3.6, cy: 3.3, r: 3.0 };
const GAMES_GAP = 0.45;
const STACKED_GAMES_GAP = 0.45;

function sparkle(cx, cy, r, fill) {
  const k = r * 0.2;
  const d = `M${n(cx)} ${n(cy - r)}Q${n(cx + k)} ${n(cy - k)} ${n(cx + r)} ${n(cy)}Q${n(cx + k)} ${n(cy + k)} ${n(cx)} ${n(cy + r)}` +
    `Q${n(cx - k)} ${n(cy + k)} ${n(cx - r)} ${n(cy)}Q${n(cx - k)} ${n(cy - k)} ${n(cx)} ${n(cy - r)}Z`;
  return `<path fill="${fill}" stroke="${fill}" stroke-width="${n(r * 0.07)}" stroke-linejoin="round" d="${d}"/>`;
}

const part = (p, x, y, s, fill) =>
  `<g fill="${fill}" transform="translate(${n(x)} ${n(y)}) scale(${n(s)}) translate(${n(-p.x)} ${n(-p.y)})">` +
  p.d.map((d) => `<path d="${d}"/>`).join("") + "</g>";

const mark = (x, y, s, fill, spark) =>
  part(ICON, x, y, s, fill) +
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">${sparkle(TWINKLE.cx, TWINKLE.cy, TWINKLE.r, spark)}</g>`;

const games = (x, baseline, fill) =>
  `<path fill="${fill}" transform="translate(${n(x)} ${n(baseline)})" d="${GAMES_WORD.d}"/>`;

/** The three Angle Games lockups in mark units, matching src/angle-games/logo.mjs. */
export const angleGamesLockups = {
  horizontal: (() => {
    const wordX = WORD.x - ICON.x;
    const wordY = WORD.y - ICON.y;
    const baseline = wordY + WORD.h;
    const gx = wordX + WORD.w + GAMES_GAP * WORD.h;
    return {
      w: gx + GAMES_WORD.w,
      h: baseline + GAMES_WORD.descender,
      draw: (cw) => mark(0, 0, 1, cw.mark, cw.spark) + part(WORD, wordX, wordY, 1, cw.word) + games(gx, baseline, cw.games),
    };
  })(),
  vertical: (() => {
    const s = 1.12;
    const gap = 4.8;
    const w = Math.max(ICON.w * s, WORD.w);
    const wordTop = ICON.h * s + gap;
    const wordBottom = wordTop + WORD.h;
    const baseline = wordBottom + STACKED_GAMES_GAP * WORD.h + GAMES_WORD.top;
    const gx = (w - GAMES_WORD.w) / 2;
    return {
      w,
      h: baseline + GAMES_WORD.descender,
      draw: (cw) =>
        mark((w - ICON.w * s) / 2, 0, s, cw.mark, cw.spark) +
        part(WORD, (w - WORD.w) / 2, wordTop, 1, cw.word) +
        games(gx, baseline, cw.games),
    };
  })(),
  mark: {
    w: ICON.w,
    h: ICON.h,
    draw: (cw) => mark(0, 0, 1, cw.mark, cw.spark),
  },
};

/** Angle Games logo as a standalone SVG string (pure JS, no Node APIs). */
export function angleGamesLogoSvg({ colourway = "dusk", lockup = "horizontal", title = "Angle Games", width } = {}) {
  const cwDef = Object.hasOwn(colourways, colourway) ? colourways[colourway] : undefined;
  if (!cwDef) throw new Error(`@angleos/brand/og: no Angle Games colourway "${colourway}" (${Object.keys(colourways).join(", ")})`);
  const l = Object.hasOwn(angleGamesLockups, lockup) ? angleGamesLockups[lockup] : undefined;
  if (!l) throw new Error(`@angleos/brand/og: no Angle Games lockup "${lockup}" (${Object.keys(angleGamesLockups).join(", ")})`);
  const cw = {
    mark: color(cwDef.mark),
    word: color(cwDef.word),
    games: color(cwDef.games),
    spark: color(cwDef.spark),
  };
  const size = width ? ` width="${n(width)}" height="${n((l.h * width) / l.w)}"` : "";
  const label = title ? ` role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>` : ` aria-hidden="true">`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(l.w)} ${n(l.h)}"${size}${label}${l.draw(cw)}</svg>`;
}

export const angleGamesLogoDataUri = (opts) => "data:image/svg+xml," + encodeURIComponent(angleGamesLogoSvg(opts));

// Drifting petal cluster in the bottom-right corner of a 420×420 frame, for OG cards and hero surfaces.
const PETALS = [
  [300, 330, 26, 30],
  [360, 250, 20, -40],
  [250, 390, 18, 70],
  [385, 375, 30, 10],
  [330, 180, 14, -70],
];

/** Bottom-right petal cluster as an SVG string for Angle Games OG cards. */
export function angleGamesPetalsSvg({ width = 420, height = 420, color: fill = color("petal-300"), peak = 0.35 } = {}) {
  const resolved = esc(color(fill) ?? (Object.hasOwn(palette, fill) ? palette[fill].hex : undefined) ?? fill);
  const paths = PETALS.map(
    ([x, y, len, deg]) =>
      `<path transform="translate(${x} ${y}) rotate(${deg})" d="M0 ${-len}C${n(len * 0.62)} ${n(-len * 0.45)} ${n(len * 0.62)} ${n(len * 0.45)} 0 ${len}C${n(-len * 0.62)} ${n(len * 0.45)} ${n(-len * 0.62)} ${n(-len * 0.45)} 0 ${-len}Z" fill="${resolved}"/>`,
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="0 0 420 420" opacity="${n(peak)}" aria-hidden="true">${paths}</svg>`;
}

export const angleGamesPetalsDataUri = (opts) => "data:image/svg+xml," + encodeURIComponent(angleGamesPetalsSvg(opts));

// The brand in one module: the palette, the approved logo colourways, the type, the marks' geometry and the line
// motif. Every project imports it (`@angleos/brand`) and src/build.mjs renders every file in dist/ from it, so a
// change here is a change everywhere. Runs anywhere: Node, browsers, edge runtimes.
//
// Source: the owner's Branding Guidelines_Angle.pdf (guidelines/; "p. n" below is its page).
import { ICON_PATHS, WORD_PATHS } from "./marks.js";

// ---------------------------------------------------------------- palette (pp. 11–16)

export const palette = {
  pear: { hex: "#E3EF26", name: "Pear", role: "Primary accent: energy, the mark" },
  castleton: { hex: "#145237", name: "Castleton Green", role: "Secondary: grounds, contrast, trust" },
  night: { hex: "#07120F", name: "Night", role: "Neutral: the default ground" },
  jet: { hex: "#2C2C2C", name: "Jet", role: "Neutral: a softer dark ground" },
  silver: { hex: "#C8C8C8", name: "Silver", role: "Neutral: a light ground, monochrome on photos" },
  white: { hex: "#FFFFFF", name: "White", role: "The wordmark on Night; light grounds" },
};

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
const mix = (a, b, t) => toHex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));

// Tints and shades (p. 12 shows Pear's): 50–400 mix the colour into white, 600–950 into black, 500 is the colour.
export function scale(hex) {
  const light = { 50: 0.1, 100: 0.2, 200: 0.4, 300: 0.6, 400: 0.8 };
  const dark = { 600: 0.8, 700: 0.6, 800: 0.4, 900: 0.2, 950: 0.1 };
  return {
    ...Object.fromEntries(Object.entries(light).map(([k, t]) => [k, mix("#FFFFFF", hex, t)])),
    500: hex.toUpperCase(),
    ...Object.fromEntries(Object.entries(dark).map(([k, t]) => [k, mix("#000000", hex, t)])),
  };
}
export const scales = {
  pear: scale(palette.pear.hex),
  castleton: scale(palette.castleton.hex),
  night: scale(palette.night.hex),
};

// WCAG 2 relative luminance and contrast ratio.
export function luminance(hex) {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// ---------------------------------------------------------------- colourways (pp. 6, 9–10)

// Every approved way to colour the logo: the ground it sits on and the colours of the mark and the wordmark. The
// first six are the angle-ai themes (angle-ai kb/Brand.md, Themes); `light` is the guide's hero on white (p. 6).
// The mono ones are for photos, gradients and non-brand grounds (p. 10).
export const colourways = {
  night: { ground: "night", mark: "pear", word: "white", note: "the default" },
  jet: { ground: "jet", mark: "pear", word: "pear" },
  castleton: { ground: "castleton", mark: "white", word: "white" },
  pear: { ground: "pear", mark: "night", word: "night" },
  silver: { ground: "silver", mark: "jet", word: "jet", note: "the AngleOS GitHub picture and the Angle vault" },
  paper: { ground: "white", mark: "castleton", word: "night", note: "light UI: passes WCAG AA" },
  light: { ground: "white", mark: "pear", word: "night", note: "print and hero art on white (p. 6); not for UI" },
  "mono-night": { ground: null, mark: "night", word: "night", note: "on light photos" },
  "mono-white": { ground: null, mark: "white", word: "white", note: "on dark photos" },
  "mono-silver": { ground: null, mark: "silver", word: "silver", note: "on dark photos, quieter" },
};
export function hex(name) {
  if (name === "currentColor") return name;
  if (!Object.hasOwn(palette, name)) {
    throw new Error(`@angleos/brand: no palette colour "${name}" (${Object.keys(palette).join(", ")})`);
  }
  return palette[name].hex;
}

// ---------------------------------------------------------------- type (pp. 17–19; angle-ai kb/Brand.md)

export const type = {
  display: { family: "Michroma", file: "fonts/michroma/Michroma-Regular.ttf", use: "Brand moments, 18 px and up, uppercase", stands_in_for: "Mugen Grotesk SemiBold (the guide's display face; needs a licence)" },
  sans: { family: "Geist", use: "UI and body text" },
  mono: { family: "Geist Mono", use: "Code, labels, technical surfaces" },
};
export const fontFiles = [
  "fonts/michroma/Michroma-Regular.ttf",
  ...["Regular", "Medium", "SemiBold", "Bold"].map((w) => `fonts/geist/Geist-${w}.ttf`),
  ...["Regular", "Medium"].map((w) => `fonts/geist/GeistMono-${w}.ttf`),
];

// ---------------------------------------------------------------- marks (pp. 5–8)

// Each part in the source's own units: its paths and its bounding box.
export const ICON = { d: ICON_PATHS, x: 33.1758, y: 48.3203, w: 31.3008, h: 11.3633 };
export const WORD = { d: WORD_PATHS, x: 69.3789, y: 52.1289, w: 57.4453, h: 7.5508 };

/** Trims a number for SVG output: 4 decimals, no trailing zeros. */
export const n = (v) => String(+v.toFixed(4));

// A CSS variable only works as a fill through style, not the fill attribute; plain colours stay attributes for tools
// that ignore CSS.
const paint = (fill) => (fill.startsWith("var(") ? `style="fill:${fill}"` : `fill="${fill}"`);
const part = (p, x, y, s, fill) =>
  `<g ${paint(fill)} transform="translate(${n(x)} ${n(y)}) scale(${n(s)}) translate(${n(-p.x)} ${n(-p.y)})">` +
  p.d.map((d) => `<path d="${d}"/>`).join("") + "</g>";

// The vertical lockup (p. 8): the icon 1.12× the wordmark's scale, centred over it, 4.8 units above. Measured from
// the guide's artwork; the horizontal lockup's spacing is the source SVG's own.
const V = { s: 1.12, gap: 4.8 };
V.w = Math.max(ICON.w * V.s, WORD.w);
V.h = ICON.h * V.s + V.gap + WORD.h;

/**
 * The four lockups (p. 8), each drawn into a box from (0, 0) to (w, h) in mark units.
 * @type {Record<string, { w: number, h: number, draw: (mark: string, word: string) => string }>}
 */
export const lockups = {
  horizontal: {
    w: WORD.x + WORD.w - ICON.x,
    h: ICON.h,
    draw: (m, w) => part(ICON, 0, 0, 1, m) + part(WORD, WORD.x - ICON.x, WORD.y - ICON.y, 1, w),
  },
  vertical: {
    w: V.w,
    h: V.h,
    draw: (m, w) => part(ICON, (V.w - ICON.w * V.s) / 2, 0, V.s, m) + part(WORD, (V.w - WORD.w) / 2, ICON.h * V.s + V.gap, 1, w),
  },
  icon: { w: ICON.w, h: ICON.h, draw: (m) => part(ICON, 0, 0, 1, m) },
  wordmark: { w: WORD.w, h: WORD.h, draw: (_, w) => part(WORD, 0, 0, 1, w) },
};

// Clear space around any lockup: the wordmark's cap height, in mark units. Minimum sizes are on-screen widths.
export const CLEAR = WORD.h;
export const MIN_WIDTH = { horizontal: 96, vertical: 56, icon: 16, wordmark: 64 };

// How the marks may and may not be used: the brand book's "Don't" list and DESIGN.md's do's and don'ts. `page` is the
// guide's page a rule comes from; a rule without one is this repo's (contrast, clear space).
export const logoRules = {
  do: [
    { text: "Use the horizontal logo by default; the vertical one for square and compact spaces, the icon alone where space is small or the brand is already established, the wordmark alone where the icon already appears.", page: 8 },
    { text: "Colour the logo only with a colourway: flat palette colours on an approved ground.", page: 9 },
    { text: "On photos, gradients or non-brand colours, use a mono colourway (Night, white or Silver).", page: 10 },
  ],
  dont: [
    { text: "Recolour outside the colourways, or use gradients, shadows, glows or outlines on the logo.", page: 10 },
    { text: "Stretch, skew, rotate or re-space the icon and wordmark, or set ANGLE in another font.", page: 5 },
    { text: "Put the logo on a busy photo without a mono colourway, or on a ground that fails 3:1 against it.", page: 10 },
    { text: "Crowd it: keep one cap height of clear space on every side." },
    { text: "Use Pear for text on white (1.3:1); use Castleton or Night." },
  ],
};

/** Places a lockup with its centre at (cx, cy), `width` wide. */
export function place(name, { cx, cy, width, mark, word = mark }) {
  const l = Object.hasOwn(lockups, name) ? lockups[name] : undefined;
  if (!l) throw new Error(`@angleos/brand: no lockup "${name}" (${Object.keys(lockups).join(", ")})`);
  const s = width / l.w;
  return `<g transform="translate(${n(cx - width / 2)} ${n(cy - (l.h * s) / 2)}) scale(${n(s)})">${l.draw(mark, word)}</g>`;
}
export function heightAt(name, width) {
  const l = Object.hasOwn(lockups, name) ? lockups[name] : undefined;
  if (!l) throw new Error(`@angleos/brand: no lockup "${name}" (${Object.keys(lockups).join(", ")})`);
  return (l.h * width) / l.w;
}

// ---------------------------------------------------------------- the line motif (pp. 1, 20–22)

/**
 * The cover composition: 45° lines rising from the bottom edge, each fading out towards the top, and horizontal
 * lines at the right edge fading out towards the diagonals. `size` sets its scale (the cover uses the frame's
 * height), `x0` where the first diagonal leaves the bottom edge, and `weight` thins or thickens the strokes.
 */
export function motif({ W, H, size = H, x0 = W - size, color, peak = 1, id = "m", diagonals = 5, horizontals = 8, weight = 1 }) {
  const stroke = 0.018 * size * weight;
  const pitch = 0.098 * size;
  const hPitch = 0.075 * size;
  let defs = "";
  let body = "";
  const grad = (gid, x1, y1, x2, y2) => {
    defs += `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}">` +
      `<stop offset="0" stop-color="${color}" stop-opacity="${peak}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>`;
  };
  for (let i = 0; i < diagonals; i++) {
    const x = x0 + i * pitch;
    const len = H + stroke;
    grad(`${id}d${i}`, x, H, x + size, H - size);
    body += `<path stroke="url(#${id}d${i})" stroke-width="${n(stroke)}" d="M${n(x - stroke)} ${n(H + stroke)}L${n(x + len)} ${n(H - len - stroke)}"/>`;
  }
  const last = x0 + (diagonals - 1) * pitch;
  for (let k = 0; k < horizontals; k++) {
    const y = H - hPitch * (k + 0.5);
    const xs = last + (H - y) + pitch * 0.9;
    if (xs >= W - stroke * 4) continue;
    grad(`${id}h${k}`, W, y, xs, y);
    body += `<path stroke="url(#${id}h${k})" stroke-width="${n(stroke)}" d="M${n(xs)} ${n(y)}H${n(W + stroke)}"/>`;
  }
  return `<defs>${defs}</defs><g fill="none">${body}</g>`;
}

/** A blueprint grid: every `step` units, a major line every `major` steps. */
export function grid({ W, H, step, major = 4, color, opacity = 0.35 }) {
  let minor = "";
  let maj = "";
  for (let i = 1; i * step < Math.max(W, H); i++) {
    const v = n(i * step);
    const d = (i * step < W ? `M${v} 0V${n(H)}` : "") + (i * step < H ? `M0 ${v}H${n(W)}` : "");
    if (i % major === 0) maj += d;
    else minor += d;
  }
  return `<path fill="none" stroke="${color}" stroke-opacity="${n(opacity * 0.55)}" stroke-width="${n(step / 24)}" d="${minor}"/>` +
    `<path fill="none" stroke="${color}" stroke-opacity="${n(opacity)}" stroke-width="${n(step / 14)}" d="${maj}"/>`;
}

/** A complete SVG document. */
export function doc(W, H, body, title = "Angle") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(W)} ${n(H)}" width="${n(W)}" height="${n(H)}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`;
}

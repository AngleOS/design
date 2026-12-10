// The brand's web fonts on the CDN (design#127): the Latin subsets of Geist and Geist Mono, content-hashed so the CDN
// serves them as immutable (src/cdn.mjs), their licence, and fonts.css, the @font-face rules that point at them for
// emails and sites to paste or link. build.mjs writes them to dist/fonts/; cdn.yml publishes them.
//
// fonts.css also declares "Geist Fallback" and "Geist Mono Fallback": Arial and Courier New resized to Geist's
// average letter width, with Geist's ascent, descent and line gap, so text barely moves when the web font swaps in
// (font-display: swap). The overrides are next/font's (capsize's): size-adjust = Geist's average width / the system
// font's, and each vertical metric is Geist's, divided by size-adjust. The self-hosted lib/fonts.css declares the same
// faces and "Michroma Fallback" (FALLBACKS); tests/fonts.test.mjs fails when its copy differs from fallbackFaces().
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const CDN_FONTS_URL = "https://cdn.anglehq.net/brand/fonts/";

/** The faces published, each the Latin subset fonts/geist/<file>-latin.woff2 (lib/fonts.css documents the subset). */
export const CDN_FACES = [
  { family: "Geist", weight: 400, file: "Geist-Regular" },
  { family: "Geist", weight: 500, file: "Geist-Medium" },
  { family: "Geist", weight: 600, file: "Geist-SemiBold" },
  { family: "Geist", weight: 700, file: "Geist-Bold" },
  { family: "Geist Mono", weight: 400, file: "GeistMono-Regular" },
  { family: "Geist Mono", weight: 500, file: "GeistMono-Medium" },
];

// English letter frequencies (per cent of letters), with a space after every 4.7 letters (the average word length):
// the text whose average width size-adjust matches. Michroma is set in capitals (lib/brand.js), so its fallback
// matches the same letters in upper case.
const FREQ = { e: 12.7, t: 9.06, a: 8.17, o: 7.51, i: 6.97, n: 6.75, s: 6.33, h: 6.09, r: 5.99, d: 4.25, l: 4.03, c: 2.78,
  u: 2.76, m: 2.41, w: 2.36, f: 2.23, g: 2.02, y: 1.97, p: 1.93, b: 1.29, v: 0.98, k: 0.77, j: 0.15, x: 0.15, q: 0.1, z: 0.07 };
FREQ[" "] = 100 / 4.7;

/**
 * The system fonts the fallbacks resize: `width` and `capsWidth` are avgWidth() of the font, in its own units, in lower
 * and upper case, measured from Liberation Sans and Liberation Mono, which have Arial's and Courier New's advance widths
 * (tests/fonts.test.mjs re-measures them, or Arial and Courier New, where they're installed).
 */
export const SYSTEM_FONTS = {
  sans: { local: ["Arial", "ArialMT", "Liberation Sans"], generic: "Arial, sans-serif", unitsPerEm: 2048, width: 905.64, capsWidth: 1223.9 },
  mono: { local: ["Courier New", "CourierNewPSMT", "Liberation Mono"], generic: '"Courier New", monospace', unitsPerEm: 2048, width: 1229, capsWidth: 1229 },
};

/** The Latin subset's unicode-range (Google Fonts' "latin"): lib/fonts.css's subsets and Michroma's only file cover it. */
export const LATIN = "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0300-0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2190-2199, U+2212, U+2215, U+FEFF, U+FFFD";

/**
 * The metric-matched fallback faces, "<family> Fallback", each a system font resized to the regular weight `file`
 * (under fonts/). Michroma's covers only LATIN, as Michroma's file does, so other scripts fall through to Geist as
 * they did before, not to an Arial blown up to Michroma's width.
 */
export const FALLBACKS = [
  { family: "Geist", file: "geist/Geist-Regular.ttf", system: "sans" },
  { family: "Geist Mono", file: "geist/GeistMono-Regular.ttf", system: "mono" },
  { family: "Michroma", file: "michroma/Michroma-Regular.ttf", system: "sans", caps: true, unicodeRange: LATIN },
];

/** Reads a TrueType font's em size, vertical metrics (OS/2 typo metrics when USE_TYPO_METRICS is set, else hhea) and a function giving a character's advance width. */
export function ttfMetrics(buf) {
  const tables = {};
  for (let i = 0; i < buf.readUInt16BE(4); i++) tables[buf.toString("latin1", 12 + i * 16, 16 + i * 16)] = buf.readUInt32BE(20 + i * 16);
  const { head, hhea, hmtx, cmap } = tables, os2 = tables["OS/2"];
  const unitsPerEm = buf.readUInt16BE(head + 18);
  const typo = os2 && buf.readUInt16BE(os2 + 62) & 0x80;
  const [ascent, descent, lineGap] = typo ? [68, 70, 72].map((o) => buf.readInt16BE(os2 + o)) : [4, 6, 8].map((o) => buf.readInt16BE(hhea + o));
  const longMetrics = buf.readUInt16BE(hhea + 34);
  const advanceOf = (glyph) => buf.readUInt16BE(hmtx + 4 * Math.min(glyph, longMetrics - 1));
  // cmap: the Unicode BMP subtable, format 4 (every font here has one).
  let sub;
  for (let i = 0; i < buf.readUInt16BE(cmap + 2); i++) {
    const rec = cmap + 4 + i * 8, at = cmap + buf.readUInt32BE(rec + 4);
    const [platform, encoding] = [buf.readUInt16BE(rec), buf.readUInt16BE(rec + 2)];
    if (buf.readUInt16BE(at) === 4 && (platform === 0 || (platform === 3 && encoding === 1))) sub = at;
  }
  if (sub === undefined) throw new Error("fonts: no format 4 Unicode cmap");
  const segs = buf.readUInt16BE(sub + 6) / 2, ends = sub + 14, starts = ends + 2 * segs + 2, deltas = starts + 2 * segs, ranges = deltas + 2 * segs;
  const glyphOf = (code) => {
    for (let s = 0; s < segs; s++) {
      if (code > buf.readUInt16BE(ends + 2 * s)) continue;
      const start = buf.readUInt16BE(starts + 2 * s), delta = buf.readUInt16BE(deltas + 2 * s), range = buf.readUInt16BE(ranges + 2 * s);
      if (code < start) return 0;
      if (!range) return (code + delta) & 0xffff;
      const g = buf.readUInt16BE(ranges + 2 * s + range + 2 * (code - start));
      return g ? (g + delta) & 0xffff : 0;
    }
    return 0;
  };
  return { unitsPerEm, ascent, descent: Math.abs(descent), lineGap, advance: (ch) => advanceOf(glyphOf(ch.codePointAt(0))) };
}

/** A font's average advance width over English text (FREQ), in its own units; `caps` sets the text in upper case. */
export function avgWidth(metrics, { caps = false } = {}) {
  const total = Object.values(FREQ).reduce((a, b) => a + b, 0);
  return Object.entries(FREQ).reduce((sum, [ch, f]) => sum + metrics.advance(caps ? ch.toUpperCase() : ch) * f, 0) / total;
}

const pct = (x) => `${(x * 100).toFixed(2)}%`;

/** The @font-face overrides that make `system` (a SYSTEM_FONTS entry) take up the space of the font `metrics` describes. */
export function fallbackOverrides(metrics, system, { caps = false } = {}) {
  const sizeAdjust = avgWidth(metrics, { caps }) / metrics.unitsPerEm / ((caps ? system.capsWidth : system.width) / system.unitsPerEm);
  const per = (v) => pct(v / metrics.unitsPerEm / sizeAdjust);
  return { "size-adjust": pct(sizeAdjust), "ascent-override": per(metrics.ascent), "descent-override": per(metrics.descent), "line-gap-override": per(metrics.lineGap) };
}

const rule = (props) => `@font-face { ${Object.entries(props).map(([k, v]) => `${k}: ${v};`).join(" ")} }`;

/** The @font-face rules of the FALLBACKS for `families`, one per line. `root` is packages/brand/. */
export function fallbackFaces(families = FALLBACKS.map((f) => f.family), root = new URL("../", import.meta.url)) {
  return families.map((family) => {
    const { file, system, caps, unicodeRange } = FALLBACKS.find((f) => f.family === family);
    const sys = SYSTEM_FONTS[system];
    return rule({
      "font-family": `"${family} Fallback"`, src: sys.local.map((n) => `local("${n}")`).join(", "),
      ...fallbackOverrides(ttfMetrics(readFileSync(new URL(`fonts/${file}`, root))), sys, { caps }),
      ...(unicodeRange ? { "unicode-range": unicodeRange } : {}),
    });
  }).join("\n");
}

/** dist/fonts/ for the CDN: [{ path, data, note }], paths relative to dist/. `root` is packages/brand/. */
export function cdnFonts(root = new URL("../", import.meta.url)) {
  const read = (p) => readFileSync(new URL(p, root));
  const files = CDN_FACES.map((face) => {
    const data = read(`fonts/geist/${face.file}-latin.woff2`);
    const hash = createHash("sha256").update(data).digest("hex").slice(0, 8);
    return { ...face, path: `fonts/geist/${face.file}-latin.${hash}.woff2`, data };
  });
  const css = `/* Geist and Geist Mono for emails and sites, from ${CDN_FONTS_URL} (Latin only). SIL Open Font License:
   ${CDN_FONTS_URL}geist/OFL.txt. Generated by packages/brand/src/fonts.mjs; the URLs change when a font does.
   Paste it into an email's <style> (Apple Mail and iOS Mail load the fonts; Gmail and Outlook drop @font-face and
   show the system font named last) or link it from a page:
   <link rel="stylesheet" href="${CDN_FONTS_URL}fonts.css">. Then:
     font-family: "Geist", "Geist Fallback", ${SYSTEM_FONTS.sans.generic};
     font-family: "Geist Mono", "Geist Mono Fallback", ${SYSTEM_FONTS.mono.generic};
   The Fallback faces are ${SYSTEM_FONTS.sans.local[0]} and ${SYSTEM_FONTS.mono.local[0]} resized to Geist's metrics, so text barely moves when Geist arrives. */
${files.map((f) => rule({ "font-family": `"${f.family}"`, src: `url("${CDN_FONTS_URL}${f.path.slice("fonts/".length)}") format("woff2")`,
    "font-weight": f.weight, "font-style": "normal", "font-display": "swap" })).join("\n")}
${fallbackFaces(["Geist", "Geist Mono"], root)}
`;
  return [
    ...files.map((f) => ({ path: f.path, data: f.data, note: `${f.family} ${f.weight}, Latin subset` })),
    { path: "fonts/geist/OFL.txt", data: read("fonts/geist/OFL.txt"), note: "the fonts' licence (SIL Open Font License 1.1)" },
    { path: "fonts/fonts.css", data: css, note: "@font-face rules for the CDN fonts, with metric-matched fallbacks" },
  ];
}

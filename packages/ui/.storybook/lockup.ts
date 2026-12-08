// The "Angle Design" lockup in Storybook's sidebar (owner decision on design#36, after filmkit's Lockup): Angle's
// horizontal logo, unchanged, then DESIGN in caps in the brand's mono face (type.mono). Storybook draws brandImage as
// an <img>, which can't load web fonts, so DESIGN is outlined from the font file the brand package ships. Written by
// main.ts, served as /angle/design/ (chrome.ts) and checked by tests/storybook-chrome.test.mjs. Runs in Node only.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import opentype from "opentype.js";
import { logoParts, n, palette, type } from "@angleos/brand";

const brandDir = dirname(fileURLToPath(import.meta.resolve("@angleos/brand/package.json")));
// The mono face at 400, filmkit's font-mono: fonts.css serves its woff2, and the brand ships a TTF beside each.
const face = readFileSync(join(brandDir, "lib/fonts.css"), "utf8").match(
  new RegExp(`font-family: "${type.mono.family}"; src: url\\("\\.\\./([^"]+)\\.woff2"\\)[^}]*font-weight: 400;`),
);
if (!face) throw new Error(`lockup.ts: no ${type.mono.family} 400 in @angleos/brand's fonts.css`);
export const fontFile = join(brandDir, `${face[1]}.ttf`);
const font = opentype.parse(readFileSync(fontFile).buffer);

export const WORD = "DESIGN";
// filmkit's Lockup in units of its font size (em): the logo 0.9em tall, a 0.75em gap, DESIGN at 0.62em tracked 0.32
// of its own size.
export const EM = { logo: 0.9, gap: 0.75, size: 0.62, tracking: 0.32 };

// Each scheme's logo is its colourway (brand.js): Night on dark, Paper on light. DESIGN is Pear on Night and
// Castleton on white (Pear on white fails AA).
export const schemes = {
  dark: { colourway: "night", word: "pear" },
  light: { colourway: "paper", word: "castleton" },
} as const;

/** The lockup's parts in mark units: the logo, then DESIGN's glyphs with their caps centred on the logo's height. */
export function lockupParts(scheme: keyof typeof schemes) {
  const { colourway, word } = schemes[scheme];
  const logo = logoParts({ colourway });
  const em = logo.height / EM.logo;
  const size = EM.size * em;
  const unit = size / font.unitsPerEm;
  const cap = font.tables.os2.sCapHeight * unit;
  const baseline = (logo.height + cap) / 2;
  let x = logo.width + EM.gap * em;
  const glyphs = [...WORD].map((c, i) => {
    const glyph = font.charToGlyph(c);
    const d = glyph.getPath(x, baseline, size).toPathData({ decimalPlaces: 4, optimize: false, flipY: false });
    x += (glyph.advanceWidth ?? 0) * unit + (i < WORD.length - 1 ? EM.tracking * size : 0);
    return d;
  });
  return { logo, glyphs, fill: palette[word].hex, width: x, height: logo.height, cap, baseline, size };
}

/** The lockup as an SVG document, labelled "Angle Design". */
export function lockupSvg(scheme: keyof typeof schemes, title: string) {
  const p = lockupParts(scheme);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(p.width)} ${n(p.height)}" role="img" aria-label="${title}">` +
    `<title>${title}</title>${p.logo.body}<g fill="${p.fill}">${p.glyphs.map((d) => `<path d="${d}"/>`).join("")}</g></svg>`
  );
}

/** Writes angle-design-{dark,light}.svg into `dir`. */
export function writeLockups(dir: string, title: string) {
  mkdirSync(dir, { recursive: true });
  for (const scheme of Object.keys(schemes) as (keyof typeof schemes)[])
    writeFileSync(join(dir, `angle-design-${scheme}.svg`), lockupSvg(scheme, title));
}

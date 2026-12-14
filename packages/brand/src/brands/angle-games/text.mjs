// Text to outlines, so every SVG Angle Games ships is self-contained (no font has to be installed to see it).
// fontkit does the shaping: opentype.js can't read the GSUB tables of some fonts, Nunito among them.
import fs from "node:fs";
import * as fontkit from "fontkit";

const cache = new Map();
export function loadFont(file) {
  if (!cache.has(file)) cache.set(file, fontkit.openSync(file));
  return cache.get(file);
}

const r = (v) => String(+v.toFixed(3));

/** The font's x-height in font units. */
export const xHeight = (font) => font.xHeight;

/** Lays `text` out from (x, y) on the baseline at `size` px/units, with kerning and optional letter-spacing (em). */
export function layout(font, text, x, y, size, { spacing = 0 } = {}) {
  const scale = size / font.unitsPerEm;
  const run = font.layout(text);
  let cx = x;
  const d = [];
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  run.glyphs.forEach((g, i) => {
    const pos = run.positions[i];
    const gx = cx + pos.xOffset * scale;
    const gy = y - pos.yOffset * scale;
    const bb = g.bbox;
    if (g.path.commands.length) {
      // font units are y-up; SVG is y-down.
      d.push(g.path.transform(scale, 0, 0, -scale, gx, gy).toSVG());
      x1 = Math.min(x1, gx + bb.minX * scale); x2 = Math.max(x2, gx + bb.maxX * scale);
      y1 = Math.min(y1, gy - bb.maxY * scale); y2 = Math.max(y2, gy - bb.minY * scale);
    }
    cx += pos.xAdvance * scale + spacing * size;
  });
  return { d: d.join(""), width: cx - x - spacing * size, bbox: { x1, y1, x2, y2 }, advance: cx - x };
}

export const pathEl = (d, fill, extra = "") => `<path ${extra}fill="${fill}" d="${d}"/>`;
export { r };

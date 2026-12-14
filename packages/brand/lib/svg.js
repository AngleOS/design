// The logo and the line motif as SVG strings, for any project and any runtime: inline them in HTML, write them to a
// file, or hand them to an image renderer (next/og, resvg, an email template).
import { CLEAR, colourways, lockups, motif, n, palette } from "./brand.js";

const esc = (v) => String(v).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]);
const colour = (v) => esc(Object.hasOwn(palette, v) ? palette[v].hex : v);

/**
 * The fills for the mark and the wordmark: a colourway's, or explicit colours (palette names or any CSS colour).
 * Neither: the CSS variables a colourway class from angle.css sets, so the page's theme decides.
 */
export function fills({ colourway, mark, word } = {}) {
  const c = colourway === undefined ? undefined : Object.hasOwn(colourways, colourway) ? colourways[colourway] : undefined;
  if (colourway !== undefined && !c) throw new Error(`@angleos/brand: no colourway "${colourway}" (${Object.keys(colourways).join(", ")})`);
  return {
    mark: colour(mark ?? c?.mark ?? "var(--angle-mark, #E3EF26)"),
    word: colour(word ?? c?.word ?? "var(--angle-word, currentColor)"),
    ground: c?.ground ? palette[c.ground].hex : undefined,
  };
}

/** A lockup's SVG markup without the outer <svg>: its viewBox and inner content. For renderers that build the element. */
export function logoParts({ lockup = "horizontal", colourway, mark, word, ground = false } = {}) {
  const l = Object.hasOwn(lockups, lockup) ? lockups[lockup] : undefined;
  if (!l) throw new Error(`@angleos/brand: no lockup "${lockup}" (${Object.keys(lockups).join(", ")})`);
  const f = fills({ colourway, mark, word });
  if (!ground || !f.ground) return { viewBox: `0 0 ${n(l.w)} ${n(l.h)}`, width: l.w, height: l.h, body: l.draw(f.mark, f.word) };
  // On its ground, with the guide's clear space (the wordmark's cap height) all round.
  const W = l.w + 2 * CLEAR, H = l.h + 2 * CLEAR;
  return {
    viewBox: `0 0 ${n(W)} ${n(H)}`, width: W, height: H,
    body: `<rect width="${n(W)}" height="${n(H)}" fill="${f.ground}"/><g transform="translate(${n(CLEAR)} ${n(CLEAR)})">${l.draw(f.mark, f.word)}</g>`,
  };
}

/**
 * The logo as a standalone SVG document. `lockup`: horizontal (default) | vertical | icon | wordmark. `width` sets a
 * pixel size (height follows); without it the SVG scales to its container. `ground: true` draws the colourway's ground.
 */
export function logoSvg({ title = "Angle", width, ...opts } = {}) {
  const p = logoParts(opts);
  const size = width ? ` width="${n(width)}" height="${n((p.height * width) / p.width)}"` : "";
  const label = title ? ` role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>` : ` aria-hidden="true">`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${p.viewBox}"${size}${label}${p.body}</svg>`;
}

/** The logo as a data: URI, for <img src>, CSS url() and renderers that take images but not markup (next/og). */
export const logoDataUri = (opts) => "data:image/svg+xml," + encodeURIComponent(logoSvg(opts));

/** Gradient ids for a motif: derived from its settings, so the same motif always gets the same ids (stable SSR). */
export function motifId(o) {
  let h = 5381;
  for (const ch of JSON.stringify(o)) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return "angle-motif-" + h.toString(36);
}

/**
 * The line motif (guide pp. 1, 20–22) as an SVG document `width` × `height` units, drawn into its bottom-right corner.
 * `color` defaults to Pear; `peak` is the lines' strongest opacity; `size` the motif's scale (default: the height).
 */
export function motifParts({ width = 1000, height = 1000, color = palette.pear.hex, peak = 1, size, x0, weight, diagonals, horizontals, id } = {}) {
  const opts = { W: width, H: height, size, x0, color: colour(color), peak, weight, diagonals, horizontals };
  for (const k of Object.keys(opts)) if (opts[k] === undefined) delete opts[k];
  return { viewBox: `0 0 ${n(width)} ${n(height)}`, body: motif({ ...opts, id: id ?? motifId(opts) }) };
}

export function motifSvg({ title, ...opts } = {}) {
  const p = motifParts(opts);
  const label = title ? ` role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>` : ` aria-hidden="true">`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${p.viewBox}" preserveAspectRatio="xMaxYMax slice"${label}${p.body}</svg>`;
}

/** The line motif as a data: URI, for <img src>, CSS url() and Satori / next/og renderers. */
export const motifDataUri = (opts) => "data:image/svg+xml," + encodeURIComponent(motifSvg(opts));

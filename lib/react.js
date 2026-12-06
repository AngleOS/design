// React components for the logo and the line motif. No hooks and no client code, so they render in Server
// Components and on the client. next/og's ImageResponse can't take raw SVG markup: give it
// <img src={logoDataUri(…)} /> from @angleos/brand instead.
import { createElement } from "react";
import { logoParts, motifParts } from "./svg.js";

const titled = (title, body) =>
  (title ? `<title>${String(title).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c])}</title>` : "") + body;
const a11y = (title) => (title ? { role: "img", "aria-label": title } : { "aria-hidden": true });

/**
 * The Angle logo. `lockup`: horizontal (default) | vertical | icon | wordmark. Colour it with `colourway` (night,
 * paper, …) or `mark`/`word` (palette names or CSS colours); with neither it follows --angle-mark and --angle-word,
 * which the angle.css colourway classes set. Size it with CSS (e.g. className="h-6 w-auto"). Other props reach <svg>.
 */
export function Logo({ lockup = "horizontal", colourway, mark, word, ground, title = "Angle", ...props }) {
  const p = logoParts({ lockup, colourway, mark, word, ground });
  return createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg", viewBox: p.viewBox, ...a11y(title), ...props,
    dangerouslySetInnerHTML: { __html: titled(title, p.body) },
  });
}

/** The icon alone; decorative unless given a `title`. */
export const Mark = ({ title = null, ...props }) => Logo({ lockup: "icon", title, ...props });

/** The wordmark alone. */
export const Wordmark = (props) => Logo({ lockup: "wordmark", ...props });

/**
 * The line motif, decorative. Fills its box from the bottom-right corner (preserveAspectRatio slice); give it the
 * box's aspect via `width`/`height` (units, default 1000 × 1000) for exact geometry. Other props reach <svg>.
 */
export function Motif({ width, height, color, peak, size, x0, weight, diagonals, horizontals, id, ...props }) {
  const p = motifParts({ width, height, color, peak, size, x0, weight, diagonals, horizontals, id });
  return createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg", viewBox: p.viewBox, preserveAspectRatio: "xMaxYMax slice", "aria-hidden": true,
    ...props, dangerouslySetInnerHTML: { __html: p.body },
  });
}

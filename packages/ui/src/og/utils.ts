import type { ImageSize, ShotFrame } from "./types.js";

/** Standard Open Graph preview dimensions (1200 × 630). */
export const OG_SIZE: ImageSize = { width: 1200, height: 630 };

/** Common social network card dimensions. */
export const SOCIAL_SIZES = {
  "1600x900": { width: 1600, height: 900 },
  "1080x1080": { width: 1080, height: 1080 },
  "1270x760": { width: 1270, height: 760 },
  "1280x720": { width: 1280, height: 720 },
} as const satisfies Record<string, ImageSize>;

export const HEADLINE_LINE_HEIGHT = 1.25;

// next/og fetches a Google Font for any character missing from the provided faces, leaking user text in the URL and
// failing offline builds. By default this keeps basic Latin + punctuation covered by compact display faces.
const DEFAULT_OUTSIDE_LATIN =
  /[^\u0020-\u007E\u00A0-\u00AC\u00AE-\u0161\u0164-\u017E\u2013\u2014\u2018-\u201A\u201C-\u201E\u2026\u20AC]/gu;

/** Encode an SVG string as a UTF-8 safe base64 data: URI (works in browsers, Edge runtimes, and Node). */
export function svgDataUri(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

export interface DrawableTitleOptions {
  maxLength?: number;
  uppercase?: boolean;
  /** RegExp matching characters to strip (defaults to characters outside standard Latin display glyphs). */
  strip?: RegExp;
}

/**
 * Sanitize a title so Satori / next/og only draws characters guaranteed to exist in the bundled font face
 * (preventing remote font fetches and awkward overflow).
 */
export function drawableTitle(
  title: string,
  fallback: string,
  { maxLength = 60, uppercase = true, strip = DEFAULT_OUTSIDE_LATIN }: DrawableTitleOptions = {},
): string {
  // Upper-case first when requested: upper-casing can map a covered character to an unsupported one (e.g. µ → Μ).
  const base = uppercase ? title.toUpperCase() : title;
  const shown = base
    .replace(strip, "")
    .replace(/ +/g, " ")
    // Drop dangling punctuation that joined a stripped segment ("Lisbon — 日本語" → "LISBON").
    .replace(/[\s\-–—:|,·]+$/u, "")
    .trim();
  if (!shown) return fallback;
  return shown.length > maxLength ? `${shown.slice(0, maxLength - 1).trimEnd()}…` : shown;
}

/** Height in pixels of the window chrome bar for a framed screenshot (`0` on iPhone). */
export function windowBarHeight(frame: Pick<ShotFrame, "kind" | "capture">): number {
  return frame.kind === "iphone" ? 0 : Math.round(frame.capture.height * 0.046);
}

/** Border thickness in pixels around a framed screenshot. */
export function deviceBorder(frame: Pick<ShotFrame, "kind" | "capture">): number {
  return frame.kind === "iphone" ? frame.capture.width * 0.028 : 2;
}

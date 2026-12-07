// Angle's OG and social card presets, for @angleos/ui/og and next/og ImageResponse. Pure JS (no Node APIs), so it
// runs in Edge runtimes, Node, and browsers. Read a font file with `readFile(ogFonts.display.url)` in Node or
// `fetch(ogFonts.display.url)` in Edge/Workers.
import { lockups, palette, type } from "./brand.js";
import { logoDataUri, motifDataUri } from "./svg.js";
import { themes } from "./theme.js";

const OG_BASE_WIDTH = 1200;
const OG_BASE_HEIGHT = 630;

/** TTF fonts shipped in @angleos/brand/fonts/ for Satori / next/og (Satori reads TTF/OTF/WOFF, not WOFF2). */
export const ogFonts = {
  display: {
    name: type.display.family,
    weight: 400,
    style: "normal",
    url: new URL("../fonts/michroma/Michroma-Regular.ttf", import.meta.url),
  },
  sans: {
    name: type.sans.family,
    weight: 500,
    style: "normal",
    url: new URL("../fonts/geist/Geist-Medium.ttf", import.meta.url),
  },
  mono: {
    name: type.mono.family,
    weight: 400,
    style: "normal",
    url: new URL("../fonts/geist/GeistMono-Regular.ttf", import.meta.url),
  },
};

function requireTheme(colourway) {
  const t = themes[colourway];
  if (!t) throw new Error(`@angleos/brand/og: no UI colourway "${colourway}" (${Object.keys(themes).join(", ")})`);
  return t;
}

/** An @angleos/ui/og theme derived from an Angle UI colourway (default: night). */
export function ogTheme(colourway = "night") {
  const t = requireTheme(colourway);
  return {
    background: t.colors.background,
    foreground: t.colors.foreground,
    muted: t.colors["muted-foreground"],
    frameBackground: t.colors.card,
    frameBorder: t.colors.border,
    fontFamily: type.display.family,
    bodyFontFamily: type.sans.family,
  };
}

/** Angle's logo as an @angleos/ui/og OgLogo descriptor using logoDataUri. */
export function ogLogo({ colourway = "night", lockup = "horizontal", height = 40 } = {}) {
  const l = lockups[lockup];
  if (!l) throw new Error(`@angleos/brand/og: no lockup "${lockup}" (${Object.keys(lockups).join(", ")})`);
  const width = Math.round((l.w / l.h) * height);
  return {
    src: logoDataUri({ colourway, lockup }),
    width,
    height,
    alt: "Angle",
  };
}

/** Angle's corner line motif as an @angleos/ui/og OgBackgroundArt descriptor using motifDataUri. */
export function ogMotif({ size = OG_BASE_HEIGHT, colourway = "night", color, peak = 0.7 } = {}) {
  const t = requireTheme(colourway);
  // Pear lines on dark grounds; Castleton Green on light grounds (Pear is 1.3:1 on white, guide p. 9).
  const lineColor = color ?? (t.scheme === "dark" ? palette.pear.hex : palette.castleton.hex);
  const rounded = Math.round(size);
  return {
    src: motifDataUri({ width: rounded, height: rounded, color: lineColor, peak }),
    width: rounded,
    height: rounded,
    position: "bottom-right",
  };
}

/**
 * Full Angle preset for @angleos/ui/og (`OgCard`, `createOgCard`, `OgFramedShot`, `createOgFramedShot`):
 * `{ theme, logo, backgroundArt, size }`, scaled cleanly to the requested image size.
 */
export function ogPreset({
  colourway = "night",
  size = { width: OG_BASE_WIDTH, height: OG_BASE_HEIGHT },
  lockup = "horizontal",
  logoHeight,
  motifPeak = 0.7,
} = {}) {
  const scale = size.width / OG_BASE_WIDTH;
  const motifSize = Math.min(size.height, OG_BASE_HEIGHT * scale);
  return {
    size,
    theme: ogTheme(colourway),
    logo: ogLogo({ colourway, lockup, height: logoHeight ?? Math.round(40 * scale) }),
    backgroundArt: ogMotif({ colourway, size: motifSize, peak: motifPeak }),
  };
}

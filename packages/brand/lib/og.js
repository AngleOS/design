// Angle and Angle Games OG / social card presets, for @angleos/ui/og and next/og ImageResponse. Pure JS (no Node APIs),
// so it runs in Edge runtimes, Node, and browsers. Read a font file with `readFile(ogFonts.display.url)` in Node or
// `fetch(ogFonts.display.url)` in Edge/Workers.
import { lockups, palette, type } from "./brand.js";
import { logoDataUri, motifDataUri } from "./svg.js";
import { themes } from "./theme.js";
import { color as angleGamesColor, themes as angleGamesThemes } from "./angle-games.js";
import { angleGamesLockups, angleGamesLogoDataUri, angleGamesLogoSvg, angleGamesPetalsDataUri, angleGamesPetalsSvg } from "./angle-games-marks.js";

export { angleGamesLogoSvg, angleGamesPetalsSvg };

const OG_BASE_WIDTH = 1200;
const OG_BASE_HEIGHT = 630;
const ANGLE_GAMES_DISPLAY = "Nunito";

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

/** TTF fonts for Angle Games OG cards (Nunito Bold for titles, Geist for body and mono). */
export const angleGamesOgFonts = {
  display: {
    name: ANGLE_GAMES_DISPLAY,
    weight: 700,
    style: "normal",
    url: new URL("../fonts/nunito/Nunito-Bold.ttf", import.meta.url),
  },
  sans: ogFonts.sans,
  mono: ogFonts.mono,
};

function resolveTarget(colourway, brand) {
  if (brand !== undefined && brand !== "angle" && brand !== "angle-games") {
    throw new Error(`@angleos/brand/og: no brand "${brand}" (angle, angle-games)`);
  }
  const cw = colourway ?? (brand === "angle-games" ? "dusk" : "night");
  if (brand === "angle-games" || (brand === undefined && Object.hasOwn(angleGamesThemes, cw))) {
    const t = Object.hasOwn(angleGamesThemes, cw) ? angleGamesThemes[cw] : undefined;
    if (!t) throw new Error(`@angleos/brand/og: no Angle Games UI colourway "${cw}" (${Object.keys(angleGamesThemes).join(", ")})`);
    return { brand: "angle-games", colourway: cw, theme: t };
  }
  const t = Object.hasOwn(themes, cw) ? themes[cw] : undefined;
  if (!t) {
    const valid = brand === "angle" ? Object.keys(themes) : [...Object.keys(themes), ...Object.keys(angleGamesThemes)];
    throw new Error(`@angleos/brand/og: no UI colourway "${cw}" (${valid.join(", ")})`);
  }
  return { brand: "angle", colourway: cw, theme: t };
}

/** An @angleos/ui/og theme derived from an Angle or Angle Games UI colourway (default: night). */
export function ogTheme(colourway = "night") {
  const { brand, theme: t } = resolveTarget(colourway);
  return {
    background: t.colors.background,
    foreground: t.colors.foreground,
    muted: t.colors["muted-foreground"],
    frameBackground: t.colors.card,
    frameBorder: t.colors.border,
    fontFamily: brand === "angle-games" ? ANGLE_GAMES_DISPLAY : type.display.family,
    bodyFontFamily: type.sans.family,
  };
}

/** Angle's or Angle Games' logo as an @angleos/ui/og OgLogo descriptor using an SVG data URI. */
export function ogLogo({ brand, colourway, lockup = "horizontal", height } = {}) {
  const target = resolveTarget(colourway, brand);
  if (target.brand === "angle-games") {
    const l = Object.hasOwn(angleGamesLockups, lockup) ? angleGamesLockups[lockup] : undefined;
    if (!l) throw new Error(`@angleos/brand/og: no Angle Games lockup "${lockup}" (${Object.keys(angleGamesLockups).join(", ")})`);
    const h = height ?? 32;
    return {
      src: angleGamesLogoDataUri({ colourway: target.colourway, lockup }),
      width: Math.round((l.w / l.h) * h),
      height: h,
      alt: "Angle Games",
    };
  }
  const l = Object.hasOwn(lockups, lockup) ? lockups[lockup] : undefined;
  if (!l) throw new Error(`@angleos/brand/og: no lockup "${lockup}" (${Object.keys(lockups).join(", ")})`);
  const h = height ?? 40;
  return {
    src: logoDataUri({ colourway: target.colourway, lockup }),
    width: Math.round((l.w / l.h) * h),
    height: h,
    alt: "Angle",
  };
}

/** Corner background art as an @angleos/ui/og OgBackgroundArt descriptor: Angle's line motif or Angle Games' petals. */
export function ogMotif({ brand, size = OG_BASE_HEIGHT, colourway, color, peak } = {}) {
  const target = resolveTarget(colourway, brand);
  const rounded = Math.round(size);
  if (target.brand === "angle-games") {
    const fill = color ?? (target.theme.scheme === "dark" ? angleGamesColor("petal-300") : angleGamesColor("petal-500"));
    return {
      src: angleGamesPetalsDataUri({ width: rounded, height: rounded, color: fill, peak: peak ?? 0.35 }),
      width: rounded,
      height: rounded,
      position: "bottom-right",
    };
  }
  // Pear lines on dark grounds; Castleton Green on light grounds (Pear is 1.3:1 on white, guide p. 9).
  const lineColor = color ?? (target.theme.scheme === "dark" ? palette.pear.hex : palette.castleton.hex);
  return {
    src: motifDataUri({ width: rounded, height: rounded, color: lineColor, peak: peak ?? 0.7 }),
    width: rounded,
    height: rounded,
    position: "bottom-right",
  };
}

/**
 * Full Angle or Angle Games preset for @angleos/ui/og (`OgCard`, `createOgCard`, `OgFramedShot`, `createOgFramedShot`):
 * `{ theme, logo, backgroundArt, size }`, scaled cleanly to the requested image size.
 */
export function ogPreset({
  brand,
  colourway,
  size = { width: OG_BASE_WIDTH, height: OG_BASE_HEIGHT },
  lockup = "horizontal",
  logoHeight,
  motifPeak,
} = {}) {
  const target = resolveTarget(colourway, brand);
  const scale = size.width / OG_BASE_WIDTH;
  const motifSize = Math.min(size.height, OG_BASE_HEIGHT * scale);
  const defaultLogoHeight = target.brand === "angle-games" ? 32 : 40;
  return {
    size,
    theme: ogTheme(target.colourway),
    logo: ogLogo({
      brand: target.brand,
      colourway: target.colourway,
      lockup,
      height: logoHeight ?? Math.round(defaultLogoHeight * scale),
    }),
    backgroundArt: ogMotif({
      brand: target.brand,
      colourway: target.colourway,
      size: motifSize,
      peak: motifPeak,
    }),
  };
}

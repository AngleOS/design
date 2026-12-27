// Angle Games, a client brand (kb/decisions/D-20261211-client-brands-live-in-design.md): Angle's own tokens (read from
// brand.js, never copied) plus four soft hues and three warm neutrals for a cozy, painterly studio. Everything Angle
// Games draws or themes comes from this one module: src/angle-games/build.mjs renders dist/angle-games/ from it, and
// `@angleos/brand/angle-games` exports it. Chosen in angle-games' D-20261210-angle-games-brand.
//
// Angle's rule still holds: hard-code none of these in an app, use the semantic tokens (`themes` below).
import { palette as angle, scale, contrast, luminance } from "./brand.js";

export { contrast, luminance, scale };

// ---------------------------------------------------------------- the hues

/** The four Angle Games hues, each with Angle's own 50–950 tint and shade scale (brand `scale()`). */
export const hues = {
  petal: { hex: "#C7758D", name: "Petal", role: "Primary: dusty rose, the mark and the main action" },
  lilac: { hex: "#A38BD6", name: "Lilac", role: "Secondary accent: dusty lavender, focus rings, hovers and soft grounds" },
  sage: { hex: "#9DBF98", name: "Sage", role: "Accent: leaves, calm and success states; balances the rose" },
  honey: { hex: "#F2B84B", name: "Honey", role: "Spark: warm gold for twinkles, rewards and highlights" },
};

/** Warm neutrals: paper-warm light, plum-dark night, and the ink for text. */
export const neutrals = {
  cream: { hex: "#FFF7EC", name: "Cream", role: "The light ground: warm paper" },
  dusk: { hex: "#241B2F", name: "Dusk", role: "The dark ground: a plum evening" },
  ink: { hex: "#2B1F33", name: "Ink", role: "Text on light grounds" },
};

/** Angle's own colours Angle Games reuses unchanged, so the family still reads as one. */
export const family = {
  fern: { ...angle.castleton, name: "Fern (Angle's Castleton Green)", role: "The tie to Angle: a deep green ground" },
  night: angle.night,
  white: angle.white,
};

export const scales = Object.fromEntries(Object.entries(hues).map(([k, v]) => [k, scale(v.hex)]));

const flat = {
  ...Object.fromEntries(Object.entries(hues).map(([k, v]) => [k, v.hex])),
  ...Object.fromEntries(Object.entries(neutrals).map(([k, v]) => [k, v.hex])),
  fern: family.fern.hex,
};
/** Resolves "petal-400", "cream", "#fff" to a hex. */
export function color(ref) {
  if (ref.startsWith("#")) return ref.toUpperCase();
  const [name, step] = ref.split("-");
  if (step) return Object.hasOwn(scales, name) && Object.hasOwn(scales[name], step) ? scales[name][step] : undefined;
  return Object.hasOwn(flat, name) ? flat[name] : undefined;
}

// Plain mixes for the surfaces between a ground and its text (the only colours not named above).
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
export const mix = (a, b, t) => toHex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));

// ---------------------------------------------------------------- shape tokens

/** Angle Games' font stacks: Geist (Angle's, with its metric-matched fallback) for UI and body, Nunito for titles and
 *  display. The theme's --font-sans and --font-display; Nunito loads from @angleos/brand/angle-games/fonts.css. */
const sans = `"Geist", "Geist Fallback", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
export const fonts = { sans, display: `"Nunito", ${sans}` };

export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 }; // px; Angle's own is 10 (0.625rem): ours is rounder
export const spacing = [4, 8, 12, 16, 24, 32, 48, 64]; // px, Angle's 4 px grid
export const fontSizes = { caption: 14, body: 18, callout: 20, title3: 24, title2: 32, title1: 44, display: 64 }; // px, for games

// ---------------------------------------------------------------- semantic themes

const C = color;
const light = {
  background: C("cream"), foreground: C("ink"),
  sunken: "#F3E6D6",
  card: "#FFFDF8", "card-foreground": C("ink"),
  popover: "#FFFDF8", "popover-foreground": C("ink"),
  primary: C("petal-700"), "primary-foreground": C("cream"),
  secondary: C("sage-100"), "secondary-foreground": C("ink"),
  muted: "#F6EBDD", "muted-foreground": "#6A5873",
  accent: C("lilac-200"), "accent-foreground": C("ink"),
  destructive: "#B3261E", caution: "#855600", success: C("sage-800"),
  border: "#EBDCCB", input: "#8A7794", ring: C("lilac-700"),
  highlight: C("honey-500"), "highlight-foreground": C("ink"),
};
const dusk = {
  background: C("dusk"), foreground: "#F8EEE6",
  sunken: scale(C("dusk"))[700],
  card: "#2D2339", "card-foreground": "#F8EEE6",
  popover: "#2D2339", "popover-foreground": "#F8EEE6",
  primary: C("petal-300"), "primary-foreground": C("dusk"),
  secondary: "#2F3B36", "secondary-foreground": "#F8EEE6",
  muted: "#3A2D49", "muted-foreground": "#CDBFD8",
  accent: "#3D3358", "accent-foreground": "#F8EEE6",
  destructive: "#FF9AA0", caution: C("honey-400"), success: C("sage-300"),
  border: "#46385A", input: "#8D79A3", ring: C("lilac-300"),
  highlight: C("honey-400"), "highlight-foreground": C("dusk"),
};
/** The semantic tokens @angleos/ui reads (its theming contract), plus `highlight`, for each Angle Games theme. */
export const themes = {
  cream: { scheme: "light", colors: light },
  dusk: { scheme: "dark", colors: dusk },
};

/** The text/ground pairs every theme must hold to WCAG AA (4.5:1 text, 3:1 for UI edges and rings). */
export function themePairs(theme) {
  if (!Object.hasOwn(themes, theme)) {
    throw new Error(`@angleos/brand/angle-games: no theme "${theme}" (${Object.keys(themes).join(", ")})`);
  }
  const c = themes[theme].colors;
  const text = [
    ["foreground", "background"], ["foreground", "sunken"], ["muted-foreground", "sunken"],
    ["card-foreground", "card"], ["popover-foreground", "popover"],
    ["primary-foreground", "primary"], ["secondary-foreground", "secondary"], ["muted-foreground", "muted"],
    ["muted-foreground", "background"], ["accent-foreground", "accent"], ["highlight-foreground", "highlight"],
    ["primary", "background"], ["destructive", "background"], ["caution", "background"], ["success", "background"],
    ["destructive", "card"], ["foreground", "muted"],
  ].map(([fg, bg]) => ({ fg, bg, min: 4.5, ratio: contrast(c[fg], c[bg]) }));
  const ui = [["ring", "background"], ["input", "background"]].map(([fg, bg]) => ({ fg, bg, min: 3, ratio: contrast(c[fg], c[bg]) }));
  return [...text, ...ui];
}

// ---------------------------------------------------------------- logo colourways

/**
 * Every approved way to colour the Angle Games logo, in Angle's own vocabulary (see @angleos/brand `colourways`): the
 * ground it sits on and flat colours for the icon (`mark`), the ANGLE wordmark (`word`), the word "games" (`games`)
 * and the twinkle (`spark`). Mono ones carry one colour, for photos and busy grounds.
 */
export const colourways = {
  dusk: { ground: "dusk", mark: "petal-400", word: "cream", games: "petal-400", spark: "honey-400", note: "the default: dark UI, splash screens, store art" },
  cream: { ground: "cream", mark: "petal-600", word: "ink", games: "petal-600", spark: "lilac-600", note: "light UI and print: the light default" },
  fern: { ground: "fern", mark: "petal-200", word: "cream", games: "petal-200", spark: "honey-400", note: "the tie to Angle's Castleton Green" },
  blush: { ground: "petal-100", mark: "petal-700", word: "ink", games: "petal-700", spark: "lilac-700", note: "secondary: soft pink panels, posters and gentle variants; dusk and cream lead" },
  "mono-ink": { ground: null, mark: "ink", word: "ink", games: "ink", spark: "ink", note: "on light photos and one-colour print" },
  "mono-cream": { ground: null, mark: "cream", word: "cream", games: "cream", spark: "cream", note: "on dark photos" },
};

/** Contrast of every graphic part of a colourway against its ground (Angle's floor for logos: 3:1). */
export function colourwayPairs(name) {
  if (!Object.hasOwn(colourways, name)) {
    throw new Error(`@angleos/brand/angle-games: no colourway "${name}" (${Object.keys(colourways).join(", ")})`);
  }
  const cw = colourways[name];
  if (!cw.ground) return [];
  return ["mark", "word", "games", "spark"].map((part) => ({ part, ratio: contrast(color(cw[part]), color(cw.ground)), min: 3 }));
}

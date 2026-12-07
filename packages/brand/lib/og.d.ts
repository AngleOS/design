// Types for @angleos/brand/og (lib/og.js).
import type { LockupName, PaletteName } from "./index.js";

export type OgColourway = "night" | "jet" | "castleton" | "pear" | "silver" | "paper";

export interface OgFontSpec {
  name: string;
  weight: 400 | 500 | 600 | 700;
  style: "normal";
  url: URL;
}

export const ogFonts: Record<"display" | "sans" | "mono", OgFontSpec>;

export interface AngleOgTheme {
  background: string;
  foreground: string;
  muted: string;
  frameBackground: string;
  frameBorder: string;
  fontFamily: string;
  bodyFontFamily: string;
}

export interface AngleOgLogo {
  src: string;
  width: number;
  height: number;
  alt: string;
}

export interface AngleOgMotif {
  src: string;
  width: number;
  height: number;
  position: "bottom-right";
}

export function ogTheme(colourway?: OgColourway): AngleOgTheme;

export function ogLogo(opts?: {
  colourway?: OgColourway;
  lockup?: LockupName;
  height?: number;
}): AngleOgLogo;

export function ogMotif(opts?: {
  size?: number;
  colourway?: OgColourway;
  color?: PaletteName | (string & {});
  peak?: number;
}): AngleOgMotif;

export function ogPreset(opts?: {
  colourway?: OgColourway;
  size?: { width: number; height: number };
  lockup?: LockupName;
  logoHeight?: number;
  motifPeak?: number;
}): {
  size: { width: number; height: number };
  theme: AngleOgTheme;
  logo: AngleOgLogo;
  backgroundArt: AngleOgMotif;
};

// Types for @angleos/brand/og (lib/og.js).
import type { LockupName, PaletteName } from "./index.js";

export type AngleOgColourway = "night" | "jet" | "castleton" | "pear" | "silver" | "paper";
export type AngleGamesOgColourway = "cream" | "dusk";
export type OgColourway = AngleOgColourway | AngleGamesOgColourway;
export type OgBrand = "angle" | "angle-games";
export type AngleGamesLockupName = "horizontal" | "vertical" | "mark";
export type OgLockupName = LockupName | AngleGamesLockupName;

export interface OgFontSpec {
  name: string;
  weight: 400 | 500 | 600 | 700;
  style: "normal";
  url: URL;
}

export const ogFonts: Record<"display" | "sans" | "mono", OgFontSpec>;
export const angleGamesOgFonts: Record<"display" | "sans" | "mono", OgFontSpec>;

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
  brand?: OgBrand;
  colourway?: OgColourway;
  lockup?: OgLockupName;
  height?: number;
}): AngleOgLogo;

export function ogMotif(opts?: {
  brand?: OgBrand;
  size?: number;
  colourway?: OgColourway;
  color?: PaletteName | (string & {});
  peak?: number;
}): AngleOgMotif;

export function angleGamesLogoSvg(opts?: {
  colourway?: string;
  lockup?: AngleGamesLockupName;
  title?: string;
  width?: number;
}): string;

export function angleGamesPetalsSvg(opts?: {
  width?: number;
  height?: number;
  color?: string;
  peak?: number;
}): string;

export function ogPreset(opts?: {
  brand?: OgBrand;
  colourway?: OgColourway;
  size?: { width: number; height: number };
  lockup?: OgLockupName;
  logoHeight?: number;
  motifPeak?: number;
}): {
  size: { width: number; height: number };
  theme: AngleOgTheme;
  logo: AngleOgLogo;
  backgroundArt: AngleOgMotif;
};

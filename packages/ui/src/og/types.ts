export interface ImageSize {
  width: number;
  height: number;
}

/** Brand-agnostic styling inputs for Satori / next/og cards (inline styles only; no CSS variables). */
export interface OgTheme {
  background: string;
  foreground: string;
  muted?: string;
  frameBackground?: string;
  frameBorder?: string;
  fontFamily: string;
  bodyFontFamily?: string;
}

/** Logo image passed into an OG card (typically a data: URI from the brand package). */
export interface OgLogo {
  src: string;
  width: number;
  height: number;
  alt?: string;
}

/** Decorative background art passed into an OG card (typically an SVG data: URI). */
export interface OgBackgroundArt {
  src: string;
  width: number;
  height: number;
  position?: "bottom-right" | "cover";
}

export type ShotFrameKind = "macos" | "windows" | "iphone";

export interface ShotFrame {
  size: ImageSize;
  kind: ShotFrameKind;
  capture: ImageSize;
  padding: number;
  logoHeight: number;
  headlineSize: number;
}

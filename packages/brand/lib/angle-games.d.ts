// Types for @angleos/brand/angle-games (lib/angle-games.js), the Angle Games client brand's tokens.
export { contrast, luminance, scale } from "./index.js";

export type Hue = "petal" | "lilac" | "sage" | "honey";
export type Neutral = "cream" | "dusk" | "ink";
export interface Swatch { hex: string; name: string; role: string }
export type Scale = Record<"50" | "100" | "200" | "300" | "400" | "500" | "600" | "700" | "800" | "900" | "950", string>;

export const hues: Record<Hue, Swatch>;
export const neutrals: Record<Neutral, Swatch>;
/** Angle's own colours Angle Games reuses (fern is Angle's Castleton Green). */
export const family: Record<string, Swatch>;
export const scales: Record<Hue, Scale>;
/** A palette name ("petal", "dusk", "fern"), a scale step ("petal-700") or a hex, as a hex. */
export function color(ref: string): string;
export function mix(a: string, b: string, t: number): string;
/** Font stacks: Geist for UI and body (`sans`), Nunito for titles and display (`display`). */
export const fonts: { sans: string; display: string };
export const radius: { sm: number; md: number; lg: number; xl: number; pill: number };
export const spacing: number[];
export const fontSizes: Record<"caption" | "body" | "callout" | "title3" | "title2" | "title1" | "display", number>;

export type ThemeName = "cream" | "dusk";
/** The semantic tokens @angleos/ui reads, plus `highlight`. */
export type ThemeToken =
  | "background" | "foreground" | "sunken" | "card" | "card-foreground" | "popover" | "popover-foreground"
  | "primary" | "primary-foreground" | "secondary" | "secondary-foreground" | "muted" | "muted-foreground"
  | "accent" | "accent-foreground" | "destructive" | "caution" | "success" | "border" | "input" | "ring"
  | "highlight" | "highlight-foreground";
export interface Theme { scheme: "light" | "dark"; colors: Record<ThemeToken, string> }
export const themes: Record<ThemeName, Theme>;
export interface Pair { fg: string; bg: string; ratio: number; min: number }
export function themePairs(theme: ThemeName): Pair[];

export type ColourwayName = "dusk" | "cream" | "fern" | "blush" | "mono-ink" | "mono-cream";
/** Colours are names for `color()` ("petal-400", "cream"); a mono colourway has no ground. */
export interface Colourway { ground: string | null; mark: string; word: string; games: string; spark: string; note: string }
export const colourways: Record<ColourwayName, Colourway>;
export function colourwayPairs(name: ColourwayName): { part: string; ratio: number; min: number }[];

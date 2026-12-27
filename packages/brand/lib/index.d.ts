// Types for @angleos/brand (lib/index.js).

export type PaletteName = "pear" | "castleton" | "night" | "jet" | "silver" | "white";
export type ColourwayName = "night" | "jet" | "castleton" | "pear" | "silver" | "paper" | "light" | "mono-night" | "mono-white" | "mono-silver";
export type LockupName = "horizontal" | "vertical" | "icon" | "wordmark";
export type ScaleStep = 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950;

export const palette: Record<PaletteName, { hex: string; name: string; role: string }>;
export const scales: Record<"pear" | "castleton" | "night", Record<ScaleStep, string>>;
export function scale(hex: string): Record<ScaleStep, string>;
export const colourways: Record<ColourwayName, { ground: PaletteName | null; mark: PaletteName; word: PaletteName; note?: string }>;
export const type: Record<"display" | "sans" | "mono", { family: string; use: string; file?: string; stands_in_for?: string }>;
export const fontFiles: string[];

export function rgb(hex: string): [number, number, number];
export function hex(name: PaletteName | "currentColor"): string;
export function luminance(hex: string): number;
/** WCAG 2 contrast ratio, 1–21. */
export function contrast(a: string, b: string): number;

export const ICON_PATHS: string[];
export const WORD_PATHS: string[];
export const ICON: { d: string[]; x: number; y: number; w: number; h: number };
export const WORD: { d: string[]; x: number; y: number; w: number; h: number };
export const lockups: Record<LockupName, { w: number; h: number; draw(mark: string, word: string): string }>;
/** Clear space round any lockup, in mark units (the wordmark's cap height). */
export const CLEAR: number;
/** Smallest on-screen width per lockup, in CSS pixels. */
export const MIN_WIDTH: Record<LockupName, number>;
/** How the marks may and may not be used; `page` is the guidelines PDF's page a rule comes from. */
export const logoRules: Record<"do" | "dont", { text: string; page?: number }[]>;
export function place(name: LockupName, o: { cx: number; cy: number; width: number; mark: string; word?: string }): string;
export function heightAt(name: LockupName, width: number): number;
export function motif(o: { W: number; H: number; size?: number; x0?: number; color: string; peak?: number; id?: string; diagonals?: number; horizontals?: number; weight?: number }): string;
export function grid(o: { W: number; H: number; step: number; major?: number; color: string; opacity?: number }): string;
export function doc(W: number, H: number, body: string, title?: string): string;
export function n(v: number): string;

/** Colours: a palette name or any CSS colour. */
export interface LogoOptions {
  lockup?: LockupName;
  colourway?: ColourwayName;
  mark?: PaletteName | (string & {});
  word?: PaletteName | (string & {});
  /** Draw the colourway's ground, with clear space all round. */
  ground?: boolean;
}
export function fills(o?: LogoOptions): { mark: string; word: string; ground?: string };
export function logoParts(o?: LogoOptions): { viewBox: string; width: number; height: number; body: string };
export function logoSvg(o?: LogoOptions & { title?: string | null; width?: number }): string;
export function logoDataUri(o?: LogoOptions & { title?: string | null; width?: number }): string;

export interface MotifOptions {
  width?: number;
  height?: number;
  color?: PaletteName | (string & {});
  peak?: number;
  size?: number;
  x0?: number;
  weight?: number;
  diagonals?: number;
  horizontals?: number;
  id?: string;
}
export function motifId(o: object): string;
export function motifParts(o?: MotifOptions): { viewBox: string; body: string };
export function motifSvg(o?: MotifOptions & { title?: string }): string;
export function motifDataUri(o?: MotifOptions & { title?: string }): string;

/** The Angle theme for @angleos/ui (lib/theme.js): each UI colourway's semantic colour tokens. */
export type ThemeColor =
  | "background" | "foreground" | "sunken" | "card" | "card-foreground" | "popover" | "popover-foreground"
  | "primary" | "primary-foreground" | "secondary" | "secondary-foreground" | "muted" | "muted-foreground"
  | "accent" | "accent-foreground" | "destructive" | "caution" | "success" | "border" | "input" | "ring"
  | "sidebar" | "sidebar-foreground" | "sidebar-primary" | "sidebar-primary-foreground"
  | "sidebar-accent" | "sidebar-accent-foreground" | "sidebar-border" | "sidebar-ring"
  | "code-keyword" | "code-string" | "code-title" | "code-number" | "code-attr" | "code-green";
export const themes: Record<"night" | "jet" | "castleton" | "pear" | "silver" | "paper", { scheme: "light" | "dark"; colors: Record<ThemeColor, string> }>;
export const chartColors: string[];
export const radius: string;

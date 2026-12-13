import type { Font } from "opentype.js";
import type { PrintBrand } from "@angleos/brand/manifest";

export { ttfFonts as printFontUrls } from "@angleos/brand/fonts";
export type { PrintBrand };

export type CardSizeId = "us" | "eu";
export type CardSizeInput = CardSizeId | "3.5x2" | "3.5x2in" | "iso" | "85x55" | "85x55mm";
export type PrintColorMode = "cmyk" | "rgb";

export interface CardSizeSpec {
  readonly id: CardSizeId;
  readonly label: string;
  readonly widthPt: number;
  readonly heightPt: number;
  readonly widthMm: number;
  readonly heightMm: number;
}

export interface PrintFonts {
  display: Font;
  sans: Font;
  mono: Font;
}

export interface PersonInput {
  name: string;
  title?: string;
  email?: string;
  phone?: string;
  phones?: (string | { label?: string; number?: string })[];
  site?: string;
}

export interface NormalizedPerson {
  name: string;
  title: string;
  email: string;
  phone: string;
  site: string;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

export interface CardLayoutOverrides {
  frontLogoWidthPt?: number;
  frontLogoX?: number;
  frontLogoY?: number;
  backLogoWidthPt?: number;
  backLogoX?: number;
  backLogoY?: number;
  nameBaselineY?: number;
  nameColor?: string;
  accentColor?: string;
}

export interface RenderBusinessCardOptions {
  brand: PrintBrand;
  person: PersonInput;
  colourway?: string;
  size?: CardSizeInput;
  colorMode?: PrintColorMode;
  fonts: PrintFonts;
  layoutOverrides?: CardLayoutOverrides;
}

export interface BusinessCardMeta {
  brand: string;
  brandName: string;
  colourway: string;
  size: CardSizeId;
  sizeLabel: string;
  colorMode: PrintColorMode;
  trimPt: { w: number; h: number };
  bleedPt: number;
  safeInsetPt: number;
  mediaPt: { w: number; h: number };
  person: NormalizedPerson;
  filenameBase: string;
}

export interface RenderedBusinessCard {
  pdf: Uint8Array;
  frontSvg: string;
  backSvg: string;
  frontProofSvg: string;
  backProofSvg: string;
  meta: BusinessCardMeta;
}

export interface CardColors {
  dark: boolean;
  ground: string;
  text: string;
  muted: string;
  accent: string;
  gridLine: string;
  gridOpacity: number;
  hatchFrame: string;
  hatchStroke: string;
  hatchAccent: string;
  motifColor: string;
  motifPeak: number;
  markHex: string;
  wordHex: string;
}

export type PrintBrandRuleCode =
  | "UNAPPROVED_COLOURWAY"
  | "UNDERSIZED_LOGO"
  | "CLEAR_SPACE_BREACH"
  | "LOGO_RULE_VIOLATION"
  | "SAFE_AREA_BREACH";

export class PrintBrandRuleError extends Error {
  readonly code: PrintBrandRuleCode;
  readonly details: Record<string, unknown>;
  constructor(code: PrintBrandRuleCode, message: string, details?: Record<string, unknown>);
}

export const CALIBRATED_CMYK: Readonly<Record<string, readonly [number, number, number, number]>>;
export const CSS_PX_TO_PT: number;
export const PRINT_CONTRAST: Readonly<{ logo: number; text: number }>;
export const CARD_SIZES: Readonly<Record<CardSizeId, CardSizeSpec>>;
export const CARD_BLEED_PT: number;
export const CARD_SAFE_INSET_PT: number;
export const CARD_CROP_GUTTER_PT: number;

export function contrast(a: string, b: string): number;
export function luminance(hex: string): number;
export function rgb(hex: string): number[];
export function normalizeHex(raw: string): string;
export function hexToRgbUnit(hex: string): [number, number, number];
export function rgbToHex(rgb: [number, number, number]): string;
export function mixHex(a: string, b: string, t: number): string;
export function hexToCmyk(hex: string): [number, number, number, number];
export function isDarkHex(hex: string): boolean;

export function assertApprovedColourway(
  brand: PrintBrand,
  colourway: string,
  options?: { requireGround?: boolean },
): PrintBrand["colourways"][string];
export function minLogoWidthPt(brand: PrintBrand, lockup?: "horizontal" | "vertical" | "icon" | "wordmark"): number;
export function assertMinLogoWidth(brand: PrintBrand, lockup: string, widthPt: number): void;
export function requiredClearSpacePt(brand: PrintBrand, lockup: string, logoWidthPt: number, logoHeightPt: number): number;
export function boxesOverlap(a: Box, b: Box, eps?: number): boolean;
export function assertClearSpace(
  brand: PrintBrand,
  options: { lockup?: string; logoBox: Box; trimBox: Box; obstacles?: Box[] },
): number;
export function assertSafeArea(brand: PrintBrand, safeBox: Box, elements?: Box[]): void;
export function assertLogoAndColorRules(
  brand: PrintBrand,
  options: { groundHex: string; markHex?: string; wordHex?: string; textColors?: { role?: string; hex: string }[] },
): void;
export function assertCardBrandRules(
  brand: PrintBrand,
  spec: {
    colourway: string;
    groundHex?: string;
    markHex?: string;
    wordHex?: string;
    trimBox: Box;
    safeBox?: Box;
    textColors?: { role?: string; hex: string }[];
    logos?: { lockup?: string; box: Box; obstacles?: Box[] }[];
    safeElements?: Box[];
  },
): void;

export function anglePrintBrand(options?: {
  fontFiles?: Partial<Record<"display" | "sans" | "mono", string[]>>;
}): PrintBrand;
export function angleGamesPrintBrand(options?: {
  fontFiles?: Partial<Record<"display" | "sans" | "mono", string[]>>;
}): PrintBrand;
export function recommendedCardColourways(brand: PrintBrand): string[];
export function defaultCardColourway(brand: PrintBrand): string;
export function resolveCardColors(brand: PrintBrand, colourwayName: string): CardColors;

export function resolveCardSize(size?: CardSizeInput): CardSizeSpec;
export function normalizePerson(input?: PersonInput, brand?: PrintBrand): NormalizedPerson;
export function renderBusinessCard(options: RenderBusinessCardOptions): RenderedBusinessCard;

export function renderCardDeskMockupSvg(options: {
  frontSvg: string;
  backSvg: string;
  size?: CardSizeInput | CardSizeSpec;
  groundHex?: string;
  title?: string;
}): string;

export interface VectorCommand {
  type: "M" | "L" | "C" | "Z";
  x?: number;
  y?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
}

export interface VectorOp {
  type: "rect" | "line" | "path";
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  strokeLinecap?: string;
  strokeLinejoin?: string;
  clip?: Box;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  commands?: VectorCommand[];
}

export function writeVectorPdf(options: {
  title?: string;
  author?: string;
  creator?: string;
  mediaW: number;
  mediaH: number;
  bleedBox: Box;
  trimBox: Box;
  artBox: Box;
  colorMode?: PrintColorMode;
  cropMarks?: boolean;
  pages: { ops: VectorOp[] }[];
}): Uint8Array;

export function commandsToSvgPath(commands: VectorCommand[]): string;
export function measureTextWidth(
  font: Font,
  text: string,
  options?: { fontSize?: number; trackingEm?: number; kerning?: boolean },
): number;
export function outlineText(
  font: Font,
  text: string,
  options?: { x?: number; y?: number; fontSize?: number; trackingEm?: number; align?: "left" | "center" | "right"; kerning?: boolean },
): {
  commands: VectorCommand[];
  width: number;
  x: number;
  y: number;
  height: number;
  capHeight: number;
  ascent: number;
  descent: number;
  bbox: Box;
};
export function parseSvgPathData(d: string): VectorCommand[];
export function parseSvgToVectorShapes(
  svg: string,
  options?: { fallbackFont?: Font },
): {
  viewBox: Box;
  shapes: {
    commands: VectorCommand[];
    fill: string;
    stroke: string;
    strokeWidth: number;
    strokeLinecap: string;
    strokeLinejoin: string;
    opacity: number;
  }[];
};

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
  | "SAFE_AREA_BREACH"
  | "CUT_CONTOUR_BREACH";

export type StickerShapeId = "icon" | "horizontal" | "badge" | "motif";
export type StickerShapeInput = StickerShapeId | "mark" | "lockup" | "circle";

export interface StickerShapeSpec {
  readonly id: StickerShapeId;
  readonly label: string;
  readonly description: string;
}

export interface StickerLayoutOverrides {
  logoWidthPt?: number;
  cutOffsetPt?: number;
  accentColor?: string;
  textColor?: string;
}

export interface RenderStickerOptions {
  brand: PrintBrand;
  shape?: StickerShapeInput;
  colourway?: string;
  colorMode?: PrintColorMode;
  dpi?: number;
  fonts: PrintFonts;
  layoutOverrides?: StickerLayoutOverrides;
}

export interface CutContourInfo {
  pathD: string;
  commands: VectorCommand[];
  bbox: Box;
  minClearancePt: number;
  spotName: string;
  strokeHex: string;
}

export interface StickerMeta {
  brand: string;
  brandName: string;
  shape: StickerShapeId;
  shapeLabel: string;
  colourway: string;
  colorMode: PrintColorMode;
  cutPt: { w: number; h: number };
  cutIn: { w: number; h: number };
  bleedPt: number;
  mediaPt: { w: number; h: number };
  dpi: number;
  pngPx: { w: number; h: number };
  minClearancePt: number;
  filenameBase: string;
}

export interface RenderedSticker {
  pdf: Uint8Array;
  cutSvg: string;
  trimmedSvg: string;
  proofSvg: string;
  cutContour: CutContourInfo;
  meta: StickerMeta;
}

export interface RenderStickerSetOptions {
  brand: PrintBrand;
  colourway?: string;
  colorMode?: PrintColorMode;
  dpi?: number;
  shapes?: readonly StickerShapeInput[];
  fonts: PrintFonts;
}

export interface RenderedStickerSet {
  brand: string;
  brandName: string;
  colourway: string;
  colorMode: PrintColorMode;
  dpi: number;
  shapes: StickerShapeId[];
  stickers: Partial<Record<StickerShapeId, RenderedSticker>>;
  sheetFilenameBase: string;
}

export interface CutContourClearance {
  allInside: boolean;
  minClearancePt: number;
  outsideCount: number;
  contourBbox: Box;
}

export interface PngMetadata {
  width: number;
  height: number;
  pixelsPerMeterX: number | null;
  pixelsPerMeterY: number | null;
  unit: number | null;
  dpiX: number | null;
  dpiY: number | null;
}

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
export const STICKER_SHAPES: readonly StickerShapeId[];
export const STICKER_SHAPE_SPECS: Readonly<Record<StickerShapeId, StickerShapeSpec>>;
export const STICKER_BLEED_PT: number;
export const STICKER_MEDIA_GUTTER_PT: number;
export const STICKER_SAFE_MARGIN_PT: number;
export const STICKER_DPI: number;
export const CUT_CONTOUR_SPOT_NAME: string;
export const CUT_CONTOUR_HEX: string;
export const CUT_CONTOUR_CMYK: readonly [number, number, number, number];
export const CUT_CONTOUR_STROKE_PT: number;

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
export function assertCutContour(
  brand: PrintBrand,
  spec: {
    cutCommands: VectorCommand[];
    artworkPoints: [number, number][];
    minOffsetPt?: number;
  },
): CutContourClearance;
export function assertStickerBrandRules(
  brand: PrintBrand,
  spec: {
    colourway: string;
    groundHex?: string;
    markHex?: string;
    wordHex?: string;
    cutCommands: VectorCommand[];
    artworkPoints: [number, number][];
    minOffsetPt?: number;
    textColors?: { role?: string; hex: string }[];
    logos?: { lockup?: string; box: Box; points?: [number, number][]; obstacles?: Box[] }[];
  },
): CutContourClearance;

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

export function renderStickerSheetMockupSvg(options: {
  stickers: readonly RenderedSticker[] | Partial<Record<StickerShapeId, RenderedSticker>>;
  groundHex?: string;
  title?: string;
}): string;

export function resolveStickerShape(shape?: StickerShapeInput): StickerShapeSpec;
export function renderSticker(options: RenderStickerOptions): RenderedSticker;
export function renderStickerSet(options: RenderStickerSetOptions): RenderedStickerSet;

export function sampleCommands(commands: VectorCommand[], stepsPerCubic?: number): [number, number][][];
export function pointsBbox(points: [number, number][]): Box;
export function collectArtworkPoints(
  ops: VectorOp[],
  options?: { stepsPerCubic?: number },
): { points: [number, number][]; bbox: Box };
export function convexHull(points: [number, number][]): [number, number][];
export function circleContourCommands(cx: number, cy: number, r: number): VectorCommand[];
export function offsetConvexPolygon(hull: [number, number][], radius: number): VectorCommand[];
export function roundedRectCore(x: number, y: number, w: number, h: number, r: number): [number, number][];
export function chamferedRoundedRectCore(
  x: number,
  y: number,
  w: number,
  h: number,
  chamfer: number,
  r: number,
): [number, number][];
export function measureCutContourClearance(
  artworkPoints: [number, number][],
  contourCommands: VectorCommand[],
  options?: { stepsPerCubic?: number },
): CutContourClearance;

export function setPngDpi(pngBytes: Uint8Array, dpi?: number): Uint8Array;
export function readPngMetadata(pngBytes: Uint8Array): PngMetadata;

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
  spotFill?: string;
  spotStroke?: string;
  spotTint?: number;
  strokeWidth?: number;
  strokeLinecap?: string;
  strokeLinejoin?: string;
  clip?: Box;
  clipCommands?: VectorCommand[];
  layer?: string;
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

export interface PdfSpotColor {
  name: string;
  cmyk?: readonly [number, number, number, number];
  overprint?: boolean;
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
  spotColors?: PdfSpotColor[];
  layers?: string[];
  pages: { ops: VectorOp[]; clipCommands?: VectorCommand[]; layerClips?: Record<string, VectorCommand[]> }[];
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

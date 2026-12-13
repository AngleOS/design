import type { Font } from "opentype.js";
import type {
  ApparelLockup,
  CardSizeInput,
  EmbroideryProductId,
  PersonInput,
  PrintBrand,
  PrintColorMode,
  PrintFonts,
  RenderedBusinessCard,
  RenderedEmbroideryVariant,
  RenderedSticker,
  RenderedStickerSet,
  RenderedTeePrint,
  StickerShapeId,
  StickerShapeInput,
  TeePlacementInput,
  ThreadChartId,
} from "./index.js";

export const BUNDLED_FONT_PATHS: Readonly<{
  michroma: string;
  geistRegular: string;
  geistMedium: string;
  geistSemiBold: string;
  geistBold: string;
  geistMonoRegular: string;
  geistMonoMedium: string;
  nunitoSemiBold: string;
  nunitoBold: string;
}>;

export function loadFontFile(filePath: string): Font;
export function loadPrintFonts(brand?: PrintBrand): PrintFonts;
export function loadPrintBrand(brandSpec: string): PrintBrand;
export function renderSvgToPng(svg: string, options?: { width?: number }): Buffer;
export function renderSvgToPngAsync(svg: string, options?: { width?: number }): Promise<Buffer>;

export interface GenerateBusinessCardOptions {
  brand: string | PrintBrand;
  person: PersonInput;
  colourway?: string;
  size?: CardSizeInput;
  colorMode?: PrintColorMode;
  outDir?: string;
  mockupWidth?: number;
}

export interface GeneratedBusinessCardFiles extends RenderedBusinessCard {
  mockupSvg: string;
  mockupPng: Buffer;
  paths?: {
    pdf: string;
    mockupPng: string;
    frontSvg: string;
    backSvg: string;
  };
}

export function generateBusinessCardFiles(options: GenerateBusinessCardOptions): Promise<GeneratedBusinessCardFiles>;

export function renderStickerToPngAsync(sticker: RenderedSticker, options?: { dpi?: number }): Promise<Buffer>;

export interface GenerateStickerFilesOptions {
  brand: string | PrintBrand;
  shape?: "all" | StickerShapeInput | readonly StickerShapeInput[];
  colourway?: string;
  colorMode?: PrintColorMode;
  dpi?: number;
  outDir?: string;
  mockupWidth?: number;
}

export interface GeneratedStickerFiles extends RenderedStickerSet {
  pngs: Partial<Record<StickerShapeId, Buffer>>;
  mockupSvg: string;
  mockupPng: Buffer;
  paths?: {
    shapes: Partial<Record<StickerShapeId, { pdf: string; svg: string; png: string }>>;
    mockupPng: string;
    mockupSvg: string;
  };
}

export function generateStickerFiles(options: GenerateStickerFilesOptions): Promise<GeneratedStickerFiles>;

export interface GenerateTeeOptions {
  brand: string | PrintBrand;
  colourway?: string;
  placement?: TeePlacementInput;
  lockup?: ApparelLockup;
  garmentHex?: string;
  colorMode?: PrintColorMode;
  dpi?: number;
  outDir?: string;
  mockupWidth?: number;
}

export interface GeneratedTeeFiles extends RenderedTeePrint {
  printPng: Buffer;
  mockupSvg: string;
  mockupPng: Buffer;
  paths?: {
    png: string;
    svg: string;
    pdf: string;
    mockupPng: string;
  };
}

export interface GenerateEmbroideryOptions {
  brand: string | PrintBrand;
  product?: EmbroideryProductId;
  colourway?: string;
  lockup?: ApparelLockup;
  threadChart?: ThreadChartId | string;
  printfulOnly?: boolean;
  garmentHex?: string;
  widthIn?: number;
  outDir?: string;
  mockupWidth?: number;
}

export interface GeneratedEmbroideryFiles extends RenderedEmbroideryVariant {
  mockupSvg: string;
  mockupPng: Buffer;
  paths?: {
    svg: string;
    pdf: string;
    threadsJson: string;
    threadsTxt: string;
    mockupPng: string;
  };
}

export function generateTeeFiles(options: GenerateTeeOptions): Promise<GeneratedTeeFiles>;
export function generateEmbroideryFiles(options: GenerateEmbroideryOptions): Promise<GeneratedEmbroideryFiles>;
export function generatePoloFiles(options: Omit<GenerateEmbroideryOptions, "product">): Promise<GeneratedEmbroideryFiles>;
export function generateHatFiles(options: Omit<GenerateEmbroideryOptions, "product">): Promise<GeneratedEmbroideryFiles>;

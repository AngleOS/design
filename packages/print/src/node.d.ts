import type { Font } from "opentype.js";
import type {
  CardSizeInput,
  PersonInput,
  PrintBrand,
  PrintColorMode,
  PrintFonts,
  RenderedBusinessCard,
  RenderedSticker,
  RenderedStickerSet,
  StickerShapeId,
  StickerShapeInput,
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

import type { Font } from "opentype.js";
import type {
  CardSizeInput,
  PersonInput,
  PrintBrand,
  PrintColorMode,
  PrintFonts,
  RenderedBusinessCard,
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
    mockupSvg: string;
    frontSvg: string;
    backSvg: string;
  };
}

export function generateBusinessCardFiles(options: GenerateBusinessCardOptions): Promise<GeneratedBusinessCardFiles>;

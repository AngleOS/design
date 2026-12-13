// Types for @angleos/brand/manifest/init (lib/manifest-init.js).
import type { Brand, BrandManifestV1, FontRole } from "./manifest.js";

export const USER_AGENT: string;

export interface ExtractedLogoSvg {
  kind: "svg";
  svg: string;
  from: string;
  url?: string;
}

export interface ExtractedLogoRaster {
  kind: "png" | "jpeg";
  bytes: Uint8Array;
  from: string;
  url?: string;
}

export type ExtractedLogo = ExtractedLogoSvg | ExtractedLogoRaster;

export interface ExtractedGround {
  mode: "light" | "dark";
  hex: string;
}

export interface DownloadedFontFile {
  weight: number;
  file: string;
  bytes: Uint8Array;
}

export interface ExtractedOpenFont {
  role: FontRole;
  family: string;
  license: string;
  downloaded: DownloadedFontFile[];
  licenseFile?: { file: string; text: string };
}

export interface ExtractedProprietaryFont {
  family: string;
  suggestion?: string;
}

export interface SiteBrandExtraction {
  url: string;
  name?: string;
  logo?: ExtractedLogo;
  iconSvg?: ExtractedLogoSvg;
  accent?: string;
  ground?: ExtractedGround;
  openFonts: ExtractedOpenFont[];
  proprietaryFonts: ExtractedProprietaryFont[];
  missing: string[];
}

export interface ExtractSiteBrandOptions {
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export interface BuildBrandTemplateOptions {
  name?: string;
  slug?: string;
  url?: string;
}

export interface BrandTemplateResult {
  slug: string;
  name: string;
  manifest: BrandManifestV1;
  files: Map<string, string | Uint8Array>;
  missing: string[];
}

export interface InitBrandOptions {
  outDir?: string;
  fromUrl?: string;
  name?: string;
  slug?: string;
  url?: string;
  force?: boolean;
  fetch?: typeof fetch;
  timeoutMs?: number;
  rasterizeSvg?: false | ((svg: string, targetWidth: number) => Promise<Uint8Array | undefined>);
}

export interface InitBrandFoundSummary {
  url?: string;
  logo?: string | null;
  accent?: string | null;
  ground?: string | null;
  fonts?: string[];
}

export interface InitBrandResult {
  outDir: string;
  slug: string;
  name: string;
  manifest: BrandManifestV1;
  brand: Brand;
  files: string[];
  found: InitBrandFoundSummary;
  missing: string[];
}

export function slugifyBrand(raw: string): string;
export function openFontMatch(family: string): string | undefined;
export function openFontLicense(family: string): string | undefined;
export function parseCssColorToHex(value: string, props?: Record<string, string>): string | undefined;
export function luminance(hex: string): number;
export function contrastRatio(a: string, b: string): number;
export function hexToHsl(hex: string): [number, number, number];
export function hslToHex(hDeg: number, s: number, l: number): string;
export function permitsRobots(robots: string, path: string): boolean;
export function encodePlaceholderEmailPng(options?: {
  width?: number;
  height?: number;
  accentHex?: string;
  inkHex?: string;
}): Uint8Array;
export function extractSiteBrand(rawUrl: string, options?: ExtractSiteBrandOptions): Promise<SiteBrandExtraction>;
export function buildBrandTemplate(options?: BuildBrandTemplateOptions): BrandTemplateResult;
export function initBrand(options?: InitBrandOptions): Promise<InitBrandResult>;

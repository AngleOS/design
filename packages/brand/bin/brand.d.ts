// Types for `@angleos/brand/manifest/cli` (`bin/brand.js`).
import type { BrandManifestV1 } from "../lib/manifest.d.ts";

export const CLIENT_CDN_BASE: "https://cdn.anglehq.net/brands/";
export const IMMUTABLE_CACHE_CONTROL: "public, max-age=31536000, immutable";
export const PUBLIC_CONTENT_TYPES: Readonly<Record<string, string>>;

export interface BrandPublishValidationError {
  path: string;
  message: string;
}

export class BrandPublishError extends Error {
  readonly errors: BrandPublishValidationError[];
  constructor(message: string, errors?: BrandPublishValidationError[]);
}

export interface HashResult {
  sha256: string;
  shortHash: string;
}

export interface PlannedAsset {
  logicalPath: string;
  sourcePath: string;
  hashedPath: string;
  url: string;
  sha256: string;
  shortHash: string;
  bytesLength: number;
  contentType: string;
  cacheControl: string;
}

export interface ResolvedAssetEntry {
  hashedPath: string;
  url: string;
  sha256: string;
  contentType: string;
  cacheControl: string;
}

export interface ResolvedBrandManifest {
  version: 1;
  slug: string;
  cdnBase: string;
  urls: Record<string, string>;
  assets: Record<string, ResolvedAssetEntry>;
  logos: {
    horizontal: string;
    vertical?: string;
    icon?: string;
    wordmark?: string;
    dark?: string;
    "mono-dark"?: string;
    "mono-light"?: string;
    email: {
      light: string;
      dark?: string;
    };
  };
  fonts?: {
    role: string;
    family: string;
    files: { path: string; url: string }[];
  }[];
}

export interface UploadGroup {
  cacheControl: string;
  contentType: string;
  files: string[];
}

export interface BrandPublishPlan {
  slug: string;
  prefix: string;
  baseDir: string;
  cdnBase: string;
  publicPaths: string[];
  files: PlannedAsset[];
  resolvedManifest: ResolvedBrandManifest;
  uploadGroups: UploadGroup[];
}

export interface PlanBrandPublishOptions {
  manifestPath?: string;
  baseDir?: string;
  manifest?: BrandManifestV1;
  cdnBase?: string;
}

export interface StageBrandPublishOptions {
  stageDir?: string;
  planDir?: string;
  outManifestPath?: string;
  dryRun?: boolean;
}

export interface StagePlanLine {
  listPath: string;
  cacheControl: string;
  contentType: string;
  count: number;
}

export interface StageBrandPublishResult {
  stagedCount: number;
  planLines: StagePlanLine[];
}

export function hashBytes(bytes: Uint8Array | Buffer | string): HashResult;
export function hashFilename(relPath: string, shortHash: string): string;
export function contentTypeForAsset(relPath: string): string;
export function isWithinPublicPaths(relPath: string, publicList: readonly string[]): boolean;
export function collectManifestAssetPaths(manifest: BrandManifestV1): { fieldPath: string; relPath: string }[];
export function planBrandPublish(options?: PlanBrandPublishOptions): BrandPublishPlan;
export function verifyStagedPublish(stageDir: string, plan: BrandPublishPlan): void;
export function stageBrandPublish(plan: BrandPublishPlan, options?: StageBrandPublishOptions): StageBrandPublishResult;
export function runBrandCli(
  argv: string[],
  io?: { stdout: (chunk: string) => void; stderr: (chunk: string) => void },
): number;

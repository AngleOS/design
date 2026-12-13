// Types for @angleos/brand/manifest (lib/manifest.js).

export const BRAND_MANIFEST_SCHEMA_ID: "https://cdn.anglehq.net/schemas/brand-manifest-v1.json";
export const DEFAULT_CLIENT_CDN_BASE: "https://cdn.anglehq.net/brands/";
export const ANGLE_CDN_BASE: "https://cdn.anglehq.net/brand/";

export type FontRole = "sans" | "mono" | "display" | "serif";
export type LockupName = "horizontal" | "vertical" | "icon" | "wordmark";
export type LogoLockupKey = LockupName | "dark" | "mono-dark" | "mono-light";

export interface BrandManifestPaletteEntry {
  token?: string;
  name: string;
  hex: string;
  role: string;
}

export interface BrandManifestColourway {
  ground?: string | null;
  mark: string;
  word: string;
  note?: string;
}

export interface BrandManifestFont {
  role: FontRole;
  family: string;
  use?: string;
  files?: string[];
  license?: string;
}

export interface BrandManifestEmailLogo {
  light: string;
  dark?: string;
  width: number;
  height: number;
  alt?: string;
}

export interface BrandManifestLogos {
  horizontal: string;
  vertical?: string;
  icon?: string;
  wordmark?: string;
  dark?: string;
  "mono-dark"?: string;
  "mono-light"?: string;
  email: BrandManifestEmailLogo;
}

export interface BrandManifestRules {
  clearSpace?: string;
  minWidth?: Partial<Record<"horizontal" | "vertical" | "icon" | "wordmark", number>>;
  do?: string[];
  dont?: string[];
}

export interface BrandManifestDesign {
  intro?: string;
  atmosphere?: string;
  themeNames?: { light?: string; dark?: string };
}

export interface BrandManifestV1 {
  $schema?: string;
  slug: string;
  name: string;
  url?: string;
  address?: string;
  palette: BrandManifestPaletteEntry[];
  colourways: Record<string, BrandManifestColourway>;
  theme: string;
  fonts: BrandManifestFont[];
  logos: BrandManifestLogos;
  rules?: BrandManifestRules;
  publish: { public: string[] };
  design?: BrandManifestDesign;
}

export interface ManifestValidationError {
  path: string;
  message: string;
}

export interface ManifestValidationResult {
  valid: boolean;
  errors: ManifestValidationError[];
}

export class BrandManifestError extends Error {
  readonly errors: ManifestValidationError[];
  constructor(message: string, errors?: ManifestValidationError[]);
}

export function validateBrandManifest(data: unknown): ManifestValidationResult;

export interface ResolvedManifestInput {
  /** Optional brand slug verified against `manifest.slug` when present. */
  slug?: string;
  /** Map from logical relative asset path (e.g. `email/acme-light.png`) to hashed HTTPS CDN URL. */
  urls: Record<string, string>;
}

export interface CreateBrandOptions {
  /** Path to the brand/ folder containing theme.css, logo/, email/, and fonts/. */
  baseDir: string;
  /** Optional HTTPS CDN base URL (defaults to `https://cdn.anglehq.net/brands/<slug>/`). */
  cdnBase?: string;
  /** Optional resolved manifest written by `brand publish` so `toEmailTheme()` emits content-hashed CDN URLs. */
  resolvedManifest?: ResolvedManifestInput;
}

export interface ToEmailThemeOptions {
  /** Optional resolved manifest written by `brand publish` to override email logo URLs with content-hashed CDN URLs. */
  resolvedManifest?: ResolvedManifestInput;
}

export interface ResolvedPaletteColor {
  readonly token: string;
  readonly name: string;
  readonly hex: string;
  readonly role: string;
}

export interface ResolvedColourway {
  readonly ground: string | null;
  readonly mark: string;
  readonly word: string;
  readonly groundHex: string | null;
  readonly markHex: string;
  readonly wordHex: string;
  readonly note?: string;
}

export interface ResolvedFont {
  readonly role: FontRole;
  readonly family: string;
  readonly use: string;
  readonly files: readonly string[];
  readonly resolvedFiles: readonly string[];
  readonly license?: string;
}

export interface UiLogoSlot {
  readonly svg: string;
  readonly dataUri: string;
  readonly alt: string;
  readonly path?: string;
}

export interface UiThemeAdapter {
  themeCssPath: string;
  themeCss: string;
  themeImport: string;
  logo: {
    svg: string;
    dataUri: string;
    alt: string;
    darkSvg?: string;
    darkDataUri?: string;
  };
  logos: Partial<Record<LogoLockupKey, UiLogoSlot>>;
}

export type EmailColorKey =
  | "background" | "foreground"
  | "card" | "card-foreground"
  | "primary" | "primary-foreground"
  | "secondary" | "secondary-foreground"
  | "muted" | "muted-foreground"
  | "accent" | "accent-foreground"
  | "destructive" | "caution" | "success"
  | "border" | "input";

export interface EmailThemeInput {
  name: string;
  light: Partial<Record<EmailColorKey, string>>;
  dark?: Partial<Record<EmailColorKey, string>>;
  fontSans?: string;
  fontMono?: string;
  fontFaceCss?: string;
  radius?: string;
  logo: {
    src: string;
    darkSrc?: string;
    width: number;
    height: number;
    alt: string;
  };
  url?: string;
  address?: string;
}

export interface DesignBrand {
  name?: string;
  header?: string;
  intro?: string;
  atmosphere?: string;
  themeNames?: { light?: string; dark?: string };
  palette?: { name: string; hex: string; role: string; token?: string }[];
  fonts?: { role: string; family: string; use: string }[];
  setup?: string;
  sections?: { title: string; body: string }[];
  do?: string[];
  dont?: string[];
  prompts?: { ask: string; answer: string }[];
  beforeFinishing?: string[];
  lead?: Partial<Record<"atmosphere" | "palette" | "typography" | "tokens" | "components" | "layout" | "states" | "dos" | "prompts", string>>;
  more?: Partial<Record<"atmosphere" | "palette" | "typography" | "tokens" | "components" | "layout" | "states" | "dos" | "prompts", string>>;
}

export interface PrintBrand {
  slug: string;
  name: string;
  url?: string;
  palette: Record<string, { name: string; hex: string; role: string }>;
  colourways: Record<string, ResolvedColourway>;
  logos: Partial<Record<LogoLockupKey, { svg: string; path?: string }>>;
  logoSvg(options?: { lockup?: LockupName; colourway?: string }): string;
  fonts: {
    role: FontRole;
    family: string;
    files: string[];
    license?: string;
  }[];
  rules: {
    clearSpace?: string;
    minWidth: Partial<Record<"horizontal" | "vertical" | "icon" | "wordmark", number>>;
    do: string[];
    dont: string[];
  };
  motifSvg?: (options?: { width?: number; height?: number; color?: string; peak?: number }) => string;
}

export interface Brand {
  readonly slug: string;
  readonly name: string;
  readonly url?: string;
  readonly manifest: BrandManifestV1;
  readonly baseDir: string;
  readonly cdnBase: string;
  readonly palette: readonly ResolvedPaletteColor[];
  readonly colourways: Readonly<Record<string, ResolvedColourway>>;
  readonly fonts: readonly ResolvedFont[];
  readonly publish: { readonly public: readonly string[] };
  toUiTheme(): UiThemeAdapter;
  toEmailTheme(options?: ToEmailThemeOptions): EmailThemeInput;
  toDesignBrand(): DesignBrand;
  toPrint(): PrintBrand;
}

export function createBrand(manifest: BrandManifestV1, options: CreateBrandOptions): Brand;
export function angleBrand(): Brand;

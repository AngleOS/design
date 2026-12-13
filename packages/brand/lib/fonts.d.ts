// Types for @angleos/brand/fonts (lib/fonts.js).

export const CDN_FONTS_URL: "https://cdn.anglehq.net/brand/fonts/";

export const ttfFonts: Readonly<{
  display: URL;
  sansRegular: URL;
  sansMedium: URL;
  sansSemiBold: URL;
  sansBold: URL;
  monoRegular: URL;
  monoMedium: URL;
  angleGamesDisplay: URL;
  angleGamesDisplaySemiBold: URL;
}>;

export type FontName =
  | "Michroma-Regular"
  | "Geist-Regular"
  | "Geist-Medium"
  | "Geist-SemiBold"
  | "Geist-Bold"
  | "GeistMono-Regular"
  | "GeistMono-Medium";

export interface FontFile {
  name: FontName;
  family: "Michroma" | "Geist" | "Geist Mono";
  weight: 400 | 500 | 600 | 700;
  style: "normal";
  /** "latin": the Latin subset an English page loads; "all": the whole font, for text outside it. */
  subset: "latin" | "all";
  /** The subset's unicode-range; null for the whole font. */
  unicodeRange: string | null;
  /** The path under the package's fonts/, e.g. "geist/Geist-Regular-latin.woff2". */
  file: string;
  /** The file's URL on cdn.anglehq.net (immutable, CORS *), or null when only the package has it. */
  cdn: string | null;
}

export const fonts: FontFile[];

export interface PreloadOptions {
  /** The faces the first screen shows: two or three at most, e.g. ["Geist-Regular", "Geist-SemiBold"]. */
  critical: FontName[];
  /** "cdn" pairs with @angleos/brand/cdn-fonts.css; "local" (the default) with the files you serve. */
  source?: "local" | "cdn";
  /** Where `angle-brand fonts <dir>` is served from, for source "local" (default "/fonts/"). */
  base?: string;
  /** The URL a bundler gave each critical face's Latin subset, for source "local"; overrides base. */
  urls?: Partial<Record<FontName, string>>;
}

export interface PreloadLink {
  rel: "preload";
  as: "font";
  type: "font/woff2";
  href: string;
  crossOrigin: "anonymous";
}

export function preloadLinks(options: PreloadOptions): PreloadLink[];
export function preloadHtml(options: PreloadOptions): string;

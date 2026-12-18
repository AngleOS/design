import type { IsoDate, Url } from "./jsonld.d.ts";
import type { Alternate } from "./head.d.ts";

export interface SitemapUrl {
  /** An absolute URL, or a path when `baseUrl` is set. */
  loc: Url;
  /** When the page's content last changed (not the build's time). */
  lastmod?: IsoDate | null;
  /** Every language version of the page, this one included. */
  alternates?: readonly Alternate[];
}

export type SitemapEntry = Url | SitemapUrl;
export type SitemapIndexEntry = Url | { loc: Url; lastmod?: IsoDate | null };

export interface SitemapOptions {
  /** Resolves paths in `loc` and `href`. */
  baseUrl?: Url;
  /** Lastmod after this (plus a day) is an error. Defaults to now. */
  now?: Date;
}

export interface RobotsRule {
  userAgent: string | readonly string[];
  /** Paths starting with / or *. */
  allow?: readonly string[];
  disallow?: readonly string[];
  /** Google ignores it; Bing and others read it. */
  crawlDelay?: number;
}

export interface RobotsInput {
  /** Defaults to `[{ userAgent: "*", allow: ["/"] }]`. */
  rules?: readonly RobotsRule[];
  /** Absolute URLs, or paths when `baseUrl` is set. */
  sitemaps?: readonly Url[];
  baseUrl?: Url;
}

export declare const MAX_SITEMAP_URLS: 50000;
export declare const MAX_SITEMAP_BYTES: number;
/** sitemap.xml. Throws a SeoError listing every problem. */
export declare function sitemap(entries: readonly SitemapEntry[], options?: SitemapOptions): string;
/** A sitemap index. */
export declare function sitemapIndex(entries: readonly SitemapIndexEntry[], options?: SitemapOptions): string;
/** The newest of the values, as given. */
export declare function latestLastmod<T extends IsoDate>(...values: ReadonlyArray<T | readonly (T | null | undefined)[] | null | undefined>): T | undefined;
/** robots.txt. */
export declare function robotsTxt(input?: RobotsInput): string;

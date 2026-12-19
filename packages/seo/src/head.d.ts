import type { IsoDate, JsonLdNode, Url } from "./jsonld.d.ts";

export interface RobotsDirectives {
  /** false writes noindex. */
  index?: boolean;
  /** false writes nofollow. */
  follow?: boolean;
  noarchive?: boolean;
  nosnippet?: boolean;
  noimageindex?: boolean;
  notranslate?: boolean;
  /** Characters; -1 for no limit, 0 for no snippet. */
  maxSnippet?: number;
  maxImagePreview?: "none" | "standard" | "large";
  /** Seconds; -1 for no limit. */
  maxVideoPreview?: number;
  unavailableAfter?: IsoDate;
}

export interface OpenGraphImage {
  url: Url;
  width?: number;
  height?: number;
  alt?: string;
  /** MIME type, e.g. `image/png`. */
  type?: string;
}

export interface OpenGraphInput {
  /** `website` by default; `article` for posts. */
  type?: string;
  siteName?: string;
  /** Defaults to the page title without the template. */
  title?: string;
  /** Defaults to the description. */
  description?: string;
  /** Defaults to the canonical. */
  url?: Url;
  /** E.g. `en_US`. */
  locale?: string;
  alternateLocale?: string | readonly string[];
  /** 1200×630 for a large card. */
  image?: Url | OpenGraphImage | ReadonlyArray<Url | OpenGraphImage>;
  article?: {
    publishedTime?: IsoDate;
    modifiedTime?: IsoDate;
    author?: string | readonly string[];
    section?: string;
    tag?: string | readonly string[];
  };
}

export interface TwitterInput {
  /** `summary_large_image` when there's an image, else `summary`. */
  card?: "summary" | "summary_large_image" | "app" | "player";
  /** The site's @handle. */
  site?: string;
  creator?: string;
  /** Only to differ from og:title; X reads Open Graph otherwise. Same for description and image. */
  title?: string;
  description?: string;
  image?: Url;
  imageAlt?: string;
}

export interface Alternate {
  /** A language (`en`), language and region (`en-US`), or `x-default`. */
  hreflang: string;
  href: Url;
}

export interface HeadInput {
  /** The page's own title; the template adds the site name. */
  title: string;
  /** `"%s · Angle"`, or a function of the title. Leave it off on the home page. */
  titleTemplate?: string | ((title: string) => string);
  description?: string;
  /** The page's absolute, preferred URL. Left out on a noindex page. */
  canonical?: Url;
  /** Shorthand for `robots: { index: false }`. */
  noindex?: boolean;
  robots?: RobotsDirectives | string;
  /** Every language version of the page, this one included. */
  alternates?: readonly Alternate[];
  /** false for no Open Graph tags. */
  openGraph?: OpenGraphInput | false;
  /** false for no X card tags. */
  twitter?: TwitterInput | false;
  /** A document, a node, or nodes (joined into one @graph). */
  jsonLd?: JsonLdNode | ReadonlyArray<JsonLdNode | false | null | undefined>;
}

export type HeadTag =
  | { tag: "title"; text: string; attrs?: undefined; json?: undefined }
  | { tag: "meta" | "link"; attrs: Record<string, string>; text?: undefined; json?: undefined }
  | { tag: "script"; attrs: { type: "application/ld+json" }; json: string; text?: undefined };

/** The title with the template applied. */
export declare function formatTitle(title: string, template?: string | ((title: string) => string)): string;
/** The robots meta content, or undefined for an indexable page with no limits. */
export declare function robotsContent(robots?: RobotsDirectives | string): string | undefined;
/** The page's head tags, in order. Throws a SeoError listing every problem. */
export declare function headTags(input: HeadInput): HeadTag[];
/** One tag as HTML. */
export declare function renderTag(tag: HeadTag): string;
/** All the head tags as HTML, one per line. */
export declare function renderHead(input: HeadInput): string;

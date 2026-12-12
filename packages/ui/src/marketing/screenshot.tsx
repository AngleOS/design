import type * as React from "react";
import { cn } from "../lib/utils.js";

/** One width of a capture: its file in the fallback format and, optionally, as AVIF. */
export interface ScreenshotVariant {
  /** The file's width in pixels, its `w` descriptor in `srcset`. */
  width: number;
  /** The file in the fallback format (WebP, or PNG). */
  src: string;
  /** The same width as AVIF. */
  avif?: string;
}

export interface ScreenshotSource {
  /** The file a browser without `srcset` loads; with `variants`, use the largest. */
  src: string;
  /** AVIF of `src`, as written into its `<source srcSet>` (a density list like `a.avif 1x, b.avif 2x` works too). */
  avif?: string;
  /** The capture's intrinsic size: the `width` and `height` that reserve its box, so the page doesn't shift (CLS). */
  width?: number;
  height?: number;
  /**
   * The capture at several widths. Each `<source>` and the `<img>` list them with `w` descriptors, and the browser
   * loads the narrowest that covers `sizes` at the screen's density. Without it, `src` and `avif` are one file each.
   */
  variants?: ScreenshotVariant[];
}

export interface ScreenshotProps extends Omit<React.ComponentProps<"picture">, "children"> {
  /** Desktop (default) image source. */
  desktop: ScreenshotSource;
  /** Optional mobile image source swapped in below `mobileMedia`. */
  mobile?: ScreenshotSource;
  /** Descriptive alt text for the screenshot. */
  alt: string;
  /** Optional media query selecting `mobile` (defaults to `"(max-width: 639px)"`). */
  mobileMedia?: string;
  /**
   * How wide the image shows, for choosing among `variants`. Defaults to the full viewport, and 15rem under
   * `mobileMedia` when there is a `mobile` source (its `max-sm:w-60`). Pass the real width when it sits in a narrower
   * column (`"(min-width: 1024px) 50vw, 100vw"`), or the browser loads a wider file than it shows.
   */
  sizes?: string;
  /** Optional caption; wraps the picture in a `<figure>` when provided. */
  caption?: React.ReactNode;
  /**
   * The page's largest image above the fold (its LCP element): loads eagerly with `fetchpriority="high"`, ahead of the
   * page's other images. Set it on one screenshot a page at most; every other one loads lazily.
   */
  priority?: boolean;
  /** Extra classes applied to the inner `<img>`. */
  imgClassName?: string;
}

/** Options for `screenSources`. */
export interface ScreenSourcesOptions {
  /** The desktop capture's intrinsic size (defaults to 1440 × 900). */
  desktop?: { width: number; height: number };
  /** The phone capture's intrinsic size (defaults to 390 × 844). */
  mobile?: { width: number; height: number };
  /**
   * The widths the desktop capture was written at, as `<name>.desktop.<width>.avif` and `.webp`. Without it, the
   * desktop capture is one file, `<name>.desktop.avif` and `.webp`.
   */
  widths?: number[];
  /**
   * The capture script's manifest: each conventional file name (`home.desktop.960.avif`) to the file it wrote, such as
   * a content-hashed `home.desktop.960.3f9a1c2e.avif` that can be cached for a year. Both relative to `basePath`.
   */
  manifest?: Record<string, string>;
}

/**
 * Convention builder matching `apps/site`'s `<basePath>/<name>.<device>.<format>` captures, returning ready-to-spread
 * `{ desktop, mobile }` props for `<Screenshot />`. With `widths`, the desktop capture is
 * `<name>.desktop.<width>.<format>` at each width; with `manifest`, each name maps to the file the capture wrote.
 */
export function screenSources(
  basePath: string,
  name: string,
  options: ScreenSourcesOptions = {},
): Pick<ScreenshotProps, "desktop" | "mobile"> {
  const base = basePath.replace(/\/$/, "");
  const { manifest } = options;
  const file = (conventional: string) => {
    if (!manifest) return `${base}/${conventional}`;
    const written = manifest[conventional];
    if (!written) throw new Error(`screenSources: ${conventional} is not in the manifest`);
    return `${base}/${written}`;
  };
  const desktopSize = options.desktop ?? { width: 1440, height: 900 };
  const mobileSize = options.mobile ?? { width: 390, height: 844 };
  const mobile = { src: file(`${name}.mobile.webp`), avif: file(`${name}.mobile.avif`), ...mobileSize };
  if (!options.widths?.length) {
    return {
      desktop: { src: file(`${name}.desktop.webp`), avif: file(`${name}.desktop.avif`), ...desktopSize },
      mobile,
    };
  }
  const variant = (width: number) => ({
    width,
    src: file(`${name}.desktop.${width}.webp`),
    avif: file(`${name}.desktop.${width}.avif`),
  });
  const widths = [...new Set(options.widths)].sort((a, b) => a - b);
  const variants = widths.map(variant);
  const { src, avif } = variants[variants.length - 1]!;
  return { desktop: { src, avif, ...desktopSize, variants }, mobile };
}

/** A `srcset` of `variants` with `w` descriptors, in the format `pick` reads; undefined when none has one. */
function widthSet(variants: ScreenshotVariant[] | undefined, pick: (v: ScreenshotVariant) => string | undefined) {
  const entries = [...(variants ?? [])]
    .sort((a, b) => a.width - b.width)
    .flatMap((v) => {
      const url = pick(v);
      return url ? [`${url} ${v.width}w`] : [];
    });
  return entries.length ? entries.join(", ") : undefined;
}

export function Screenshot({
  desktop,
  mobile,
  alt,
  mobileMedia = "(max-width: 639px)",
  sizes,
  caption,
  priority = false,
  className,
  imgClassName,
  ...props
}: ScreenshotProps) {
  const sized = sizes ?? (mobile ? `${mobileMedia} 15rem, 100vw` : "100vw");
  const mobileAvif = widthSet(mobile?.variants, (v) => v.avif);
  const mobileSrc = widthSet(mobile?.variants, (v) => v.src);
  const desktopAvif = widthSet(desktop.variants, (v) => v.avif);
  const desktopSrc = widthSet(desktop.variants, (v) => v.src);
  const picture = (
    <picture data-slot="screenshot" className={cn("block", className)} {...props}>
      {(mobileAvif ?? mobile?.avif) && (
        <source
          media={mobileMedia}
          type="image/avif"
          srcSet={mobileAvif ?? mobile?.avif}
          sizes={mobileAvif ? sized : undefined}
          width={mobile?.width}
          height={mobile?.height}
        />
      )}
      {mobile && (
        <source
          media={mobileMedia}
          srcSet={mobileSrc ?? mobile.src}
          sizes={mobileSrc ? sized : undefined}
          width={mobile.width}
          height={mobile.height}
        />
      )}
      {(desktopAvif ?? desktop.avif) && (
        <source
          type="image/avif"
          srcSet={desktopAvif ?? desktop.avif}
          sizes={desktopAvif ? sized : undefined}
          width={desktop.width}
          height={desktop.height}
        />
      )}
      <img
        src={desktop.src}
        srcSet={desktopSrc}
        sizes={desktopSrc ? sized : undefined}
        alt={alt}
        width={desktop.width}
        height={desktop.height}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
        className={cn(
          "h-auto w-full rounded-lg border border-border",
          mobile && "max-sm:mx-auto max-sm:w-60",
          imgClassName,
        )}
      />
    </picture>
  );

  if (!caption) return picture;
  return (
    <figure data-slot="screenshot-figure" className="flex flex-col gap-2">
      {picture}
      <figcaption className="text-center text-sm text-muted-foreground">{caption}</figcaption>
    </figure>
  );
}

import type * as React from "react";
import { cn } from "../lib/utils.js";

export interface ScreenshotSource {
  src: string;
  avif?: string;
  width?: number;
  height?: number;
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
  /** Optional caption; wraps the picture in a `<figure>` when provided. */
  caption?: React.ReactNode;
  /** Load eagerly (e.g. above-the-fold hero shots) instead of lazily. */
  priority?: boolean;
  /** Extra classes applied to the inner `<img>`. */
  imgClassName?: string;
}

/**
 * Convention builder matching `apps/site`'s `<basePath>/<name>.<device>.<format>` captures, returning ready-to-spread
 * `{ desktop, mobile }` props for `<Screenshot />`.
 */
export function screenSources(
  basePath: string,
  name: string,
  sizes: { desktop?: { width: number; height: number }; mobile?: { width: number; height: number } } = {},
): Pick<ScreenshotProps, "desktop" | "mobile"> {
  const prefix = `${basePath.replace(/\/$/, "")}/${name}`;
  const desktopSize = sizes.desktop ?? { width: 1440, height: 900 };
  const mobileSize = sizes.mobile ?? { width: 390, height: 844 };
  return {
    desktop: { src: `${prefix}.desktop.webp`, avif: `${prefix}.desktop.avif`, ...desktopSize },
    mobile: { src: `${prefix}.mobile.webp`, avif: `${prefix}.mobile.avif`, ...mobileSize },
  };
}

export function Screenshot({
  desktop,
  mobile,
  alt,
  mobileMedia = "(max-width: 639px)",
  caption,
  priority = false,
  className,
  imgClassName,
  ...props
}: ScreenshotProps) {
  const picture = (
    <picture data-slot="screenshot" className={cn("block", className)} {...props}>
      {mobile?.avif && (
        <source
          media={mobileMedia}
          type="image/avif"
          srcSet={mobile.avif}
          width={mobile.width}
          height={mobile.height}
        />
      )}
      {mobile && (
        <source
          media={mobileMedia}
          srcSet={mobile.src}
          width={mobile.width}
          height={mobile.height}
        />
      )}
      {desktop.avif && (
        <source type="image/avif" srcSet={desktop.avif} width={desktop.width} height={desktop.height} />
      )}
      <img
        src={desktop.src}
        alt={alt}
        width={desktop.width}
        height={desktop.height}
        loading={priority ? "eager" : "lazy"}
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

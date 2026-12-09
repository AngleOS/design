import type * as React from "react";
import { warnDeprecated } from "../lib/deprecated.js";
import { cn } from "../lib/utils.js";

export interface HeroProps extends Omit<React.ComponentProps<"section">, "title"> {
  /** Main page headline (`<h1>`). */
  title: React.ReactNode;
  /** Supporting summary paragraph below the headline. */
  description?: React.ReactNode;
  /**
   * @deprecated Not rendered: a pill badge or label above the headline reads as AI-made (the hub's no-slop skill).
   * Say it in `title` or `description`. Removed in the next major release.
   */
  eyebrow?: React.ReactNode;
  /** Primary and secondary call-to-action controls. */
  actions?: React.ReactNode;
  /** Quiet note rendered below `actions` (e.g. availability or pricing note). */
  note?: React.ReactNode;
  /** Decorative background art slot (e.g. a brand's line motif), placed behind content with `aria-hidden`. */
  motif?: React.ReactNode;
  /** Optional media slot (screenshot or device frame) rendered below the hero copy. */
  media?: React.ReactNode;
  /** Use the theme's `--font-display` uppercase styling for brand moments (defaults to `true`). */
  display?: boolean;
  /** Horizontal alignment of the hero copy. */
  align?: "start" | "center";
  /** The headline's size: `md` (the default) for an inner page, `lg` for a home page's first screen. */
  size?: "md" | "lg";
}

// The headline's classes by style and size. A display face is wide, so its sizes stay a step below the sans's.
const titleClasses = {
  display: {
    md: "font-display text-2xl leading-snug tracking-wide uppercase sm:text-4xl",
    lg: "font-display text-3xl leading-snug tracking-wide uppercase sm:text-5xl lg:text-6xl",
  },
  sans: {
    md: "text-3xl font-semibold tracking-tight sm:text-5xl",
    lg: "text-4xl font-semibold tracking-tight sm:text-6xl",
  },
} as const;

export function Hero({
  title,
  description,
  eyebrow,
  actions,
  note,
  motif,
  media,
  display = true,
  align = "start",
  size = "md",
  className,
  children,
  ...props
}: HeroProps) {
  if (eyebrow !== undefined) warnDeprecated("Hero's `eyebrow` is deprecated and no longer rendered.");
  const centered = align === "center";
  return (
    <section
      data-slot="hero"
      className={cn(
        "relative isolate flex flex-col gap-6 overflow-hidden py-8 sm:py-12",
        centered ? "items-center text-center" : "items-start",
        className,
      )}
      {...props}
    >
      {motif && (
        <div
          data-slot="hero-motif"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          {motif}
        </div>
      )}
      <h1
        data-slot="hero-title"
        data-size={size}
        className={cn("max-w-3xl text-foreground", titleClasses[display ? "display" : "sans"][size])}
      >
        {title}
      </h1>
      {description && (
        <p data-slot="hero-description" className="max-w-2xl text-lg text-muted-foreground">
          {description}
        </p>
      )}
      {(actions || note) && (
        <div
          data-slot="hero-actions"
          className={cn("flex flex-col gap-2", centered ? "items-center" : "items-start")}
        >
          {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
          {note && <p className="text-sm text-muted-foreground">{note}</p>}
        </div>
      )}
      {children}
      {media && (
        <div data-slot="hero-media" className="mt-4 w-full">
          {media}
        </div>
      )}
    </section>
  );
}

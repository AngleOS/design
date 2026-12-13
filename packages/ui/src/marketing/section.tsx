import type * as React from "react";
import { type PageWidth, pageWidths } from "../components/page.js";
import { Separator } from "../components/separator.js";
import { VStack } from "../components/stack.js";
import { warnDeprecated } from "../lib/deprecated.js";
import { cn } from "../lib/utils.js";

/** A section's ground: the page's own, its muted one, or the theme's other scheme (a dark band on a light page). */
export type SectionTone = "default" | "muted" | "inverse";

/** An architectural background grid drawn from the border token on a full-bleed band. */
export type SectionPattern = "none" | "grid" | "grid-subtle";

/** An optional heading underline below a section's title. */
export type SectionRule = "none" | "hatch";

interface SectionBaseProps extends Omit<React.ComponentProps<"section">, "title"> {
  /**
   * @deprecated Not rendered: a small label above the title reads as AI-made (the hub's no-slop skill); the title
   * names the section. Removed in the next major release.
   */
  eyebrow?: React.ReactNode;
  /** Optional lead copy below the title. */
  description?: React.ReactNode;
  /** Heading level (defaults to `h2`). */
  headingAs?: "h2" | "h3";
  /** Horizontal alignment of the heading block. */
  align?: "start" | "center";
  /**
   * A full-bleed band: the section's ground runs edge to edge, and its content sits in a column of `width` with the
   * page gutters. Without it the section is as wide as its parent and has no padding of its own.
   */
  band?: boolean;
  /** The band's content column (defaults to `wide`). Only with `band`. */
  width?: PageWidth;
  /**
   * The band's ground: `muted` sets it apart in the same scheme; `inverse` puts it in the theme's dark scheme (`.dark`).
   * A brand's colourway class in `className` sets a ground of its own over either. Only with `band`, whose padding keeps
   * the content off the ground's edges.
   */
  tone?: SectionTone;
  /** The title in the theme's `--font-display`, uppercase, for a brand moment. */
  display?: boolean;
  /** An architectural drafting grid behind a full-bleed band (`grid` or `grid-subtle`). Only with `band`. */
  pattern?: SectionPattern;
  /** A 45-degree diagonal hatch underline below the section heading (`hatch`). Only with `title`. */
  rule?: SectionRule;
  /**
   * Decorative art behind the content (a brand's motif), in an `aria-hidden` layer that clips it: a 12 rem strip along
   * the band's bottom on a phone, so it stays clear of the text, and the band's full height from `lg`. Only with `band`.
   */
  motif?: React.ReactNode;
}

interface TitledSectionProps extends SectionBaseProps {
  /** Anchor id; also prefixes `${id}-title` for `aria-labelledby`. */
  id: string;
  /** Section heading. */
  title: React.ReactNode;
}

/**
 * A band whose content carries its own heading (a hero, a closing call to action): no header is rendered, and the
 * page names the `<section>` with `aria-labelledby` or `aria-label`.
 */
interface UntitledBandProps extends SectionBaseProps {
  id?: string;
  title?: undefined;
  /** The lead copy is part of the header, so it goes with a title. */
  description?: undefined;
  /** The heading underline is part of the header, so it goes with a title. */
  rule?: undefined;
  band: true;
}

/** A titled section, or a band without a title. A section that isn't a band always has a title. */
export type SectionProps = TitledSectionProps | UntitledBandProps;

const tones: Record<SectionTone, string | undefined> = {
  default: undefined,
  muted: "bg-muted text-foreground",
  // The theme's `.dark` tokens apply to this subtree; the ground and text then read them.
  inverse: "dark bg-background text-foreground",
};

const patterns: Record<SectionPattern, string | undefined> = {
  none: undefined,
  grid: "pattern-grid",
  "grid-subtle": "pattern-grid-subtle",
};

// The gutters Page sets: 16 px on a phone and 24 px from sm, each at least the safe area's inset on its side.
const gutters = "px-safe-4 sm:px-safe-6";

export function Section({
  id,
  title,
  eyebrow,
  description,
  headingAs: Heading = "h2",
  align = "start",
  band = false,
  width = "wide",
  tone = "default",
  display = false,
  pattern = "none",
  rule = "none",
  motif,
  className,
  children,
  ...props
}: SectionProps) {
  if (eyebrow !== undefined) warnDeprecated("Section's `eyebrow` is deprecated and no longer rendered.");
  const hasTitle = title !== undefined && title !== null;
  const titleId = hasTitle ? `${id}-title` : undefined;
  const content = (
    <>
      {hasTitle && (
        <VStack
          data-slot="section-header"
          gap="xs"
          align={align === "center" ? "center" : undefined}
          className={cn(align === "center" && "text-center")}
        >
          <Heading
            id={titleId}
            className={cn(
              "text-2xl text-foreground sm:text-3xl",
              display ? "font-display leading-snug tracking-wide uppercase" : "font-semibold tracking-tight",
            )}
          >
            {title}
          </Heading>
          {rule === "hatch" && <Separator variant="hatch" data-slot="section-rule" className="my-1 w-24" />}
          {description && (
            <p className={cn("max-w-2xl text-muted-foreground", align === "center" && "mx-auto")}>{description}</p>
          )}
        </VStack>
      )}
      {children}
    </>
  );
  if (!band) {
    return (
      <VStack
        as="section"
        id={id}
        data-slot="section"
        aria-labelledby={titleId}
        gap="lg"
        className={className}
        {...props}
      >
        {content}
      </VStack>
    );
  }
  return (
    <section
      id={id}
      data-slot="section"
      data-band=""
      data-tone={tone}
      data-pattern={pattern !== "none" ? pattern : undefined}
      aria-labelledby={titleId}
      className={cn("w-full", tones[tone], patterns[pattern], motif && "relative isolate overflow-hidden", className)}
      {...props}
    >
      {motif && (
        <div
          data-slot="section-motif"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-48 overflow-hidden lg:inset-y-0 lg:h-auto"
        >
          {motif}
        </div>
      )}
      <VStack
        data-slot="section-column"
        gap="lg"
        paddingY={{ base: "2xl", md: "3xl" }}
        className={cn("mx-auto w-full", gutters, pageWidths[width])}
      >
        {content}
      </VStack>
    </section>
  );
}

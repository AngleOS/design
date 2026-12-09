import type * as React from "react";
import { warnDeprecated } from "../lib/deprecated.js";
import { cn } from "../lib/utils.js";

export interface CtaProps extends Omit<React.ComponentProps<"section">, "title"> {
  /** Call-to-action heading. */
  title: React.ReactNode;
  /** Optional supporting copy. */
  description?: React.ReactNode;
  /**
   * @deprecated Not rendered: a small label above the heading reads as AI-made (the hub's no-slop skill). Removed in
   * the next major release.
   */
  eyebrow?: React.ReactNode;
  /** Action buttons or links. */
  actions: React.ReactNode;
  /** Quiet footnote below `actions`. */
  note?: React.ReactNode;
  /** Decorative background art slot placed behind content (`aria-hidden`). */
  motif?: React.ReactNode;
  /** Visual framing: `card` (bordered surface), `band` (tinted divider band), or `inline` (open layout). */
  variant?: "card" | "band" | "inline";
  /** Horizontal alignment. */
  align?: "start" | "center";
  /** Heading level (defaults to `h2`). */
  headingAs?: "h2" | "h3";
}

export function Cta({
  title,
  description,
  eyebrow,
  actions,
  note,
  motif,
  variant = "card",
  align = "start",
  headingAs: Heading = "h2",
  className,
  ...props
}: CtaProps) {
  if (eyebrow !== undefined) warnDeprecated("Cta's `eyebrow` is deprecated and no longer rendered.");
  const centered = align === "center";
  return (
    <section
      data-slot="cta"
      data-variant={variant}
      className={cn(
        "relative isolate flex flex-col gap-5 overflow-hidden",
        centered ? "items-center text-center" : "items-start",
        variant === "card" && "rounded-2xl border border-border bg-card p-6 text-card-foreground sm:p-10",
        variant === "band" && "border-y border-border bg-muted/50 px-6 py-10 sm:py-14",
        className,
      )}
      {...props}
    >
      {motif && (
        <div
          data-slot="cta-motif"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          {motif}
        </div>
      )}
      <div className={cn("flex flex-col gap-2", centered && "items-center")}>
        <Heading className="max-w-2xl text-2xl font-semibold tracking-tight sm:text-3xl">{title}</Heading>
        {description && <p className="max-w-xl text-muted-foreground">{description}</p>}
      </div>
      <div className={cn("flex flex-col gap-2", centered ? "items-center" : "items-start")}>
        <div className="flex flex-wrap items-center gap-3">{actions}</div>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
    </section>
  );
}

import type * as React from "react";
import { cn } from "../lib/utils.js";

export interface SectionProps extends Omit<React.ComponentProps<"section">, "title"> {
  /** Anchor id; also prefixes `${id}-title` for `aria-labelledby`. */
  id: string;
  /** Section heading. */
  title: React.ReactNode;
  /** Optional small label above the title. */
  eyebrow?: React.ReactNode;
  /** Optional lead copy below the title. */
  description?: React.ReactNode;
  /** Heading level (defaults to `h2`). */
  headingAs?: "h2" | "h3";
  /** Horizontal alignment of the heading block. */
  align?: "start" | "center";
}

export function Section({
  id,
  title,
  eyebrow,
  description,
  headingAs: Heading = "h2",
  align = "start",
  className,
  children,
  ...props
}: SectionProps) {
  const titleId = `${id}-title`;
  return (
    <section
      id={id}
      data-slot="section"
      aria-labelledby={titleId}
      className={cn("flex flex-col gap-6", className)}
      {...props}
    >
      <div
        data-slot="section-header"
        className={cn("flex flex-col gap-2", align === "center" && "items-center text-center")}
      >
        {eyebrow && (
          <p data-slot="eyebrow" className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            {eyebrow}
          </p>
        )}
        <Heading id={titleId} className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </Heading>
        {description && (
          <p className={cn("max-w-2xl text-muted-foreground", align === "center" && "mx-auto")}>{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}

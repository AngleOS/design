import type * as React from "react";
import { VStack } from "../components/stack.js";
import { Text } from "../components/text.js";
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
    <VStack as="section" id={id} data-slot="section" aria-labelledby={titleId} gap="lg" className={className} {...props}>
      <VStack
        data-slot="section-header"
        gap="xs"
        align={align === "center" ? "center" : undefined}
        className={cn(align === "center" && "text-center")}
      >
        {eyebrow && (
          <Text data-slot="eyebrow" variant="caption" tone="muted" className="tracking-wider uppercase">
            {eyebrow}
          </Text>
        )}
        <Heading id={titleId} className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </Heading>
        {description && (
          <p className={cn("max-w-2xl text-muted-foreground", align === "center" && "mx-auto")}>{description}</p>
        )}
      </VStack>
      {children}
    </VStack>
  );
}

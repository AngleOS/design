import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cn } from "../lib/utils.js";

// One type scale for app copy (design#75), the six sizes angle-ai's pages already use: a page's h1 (title), a card's
// or section's heading (headline), body copy and controls (body), a row's name (callout), help and meta text
// (footnote), a group's label (caption). A server component; Heading shares its classes.
export const textVariants = cva("", {
  variants: {
    variant: {
      title: "font-semibold text-2xl tracking-tight",
      headline: "font-semibold text-lg",
      body: "text-sm",
      callout: "font-medium text-sm",
      footnote: "text-xs",
      caption: "font-medium text-xs",
    },
    tone: {
      default: "",
      muted: "text-muted-foreground",
      danger: "text-destructive",
      success: "text-success",
    },
    truncate: {
      true: "truncate",
      false: "",
    },
  },
  defaultVariants: { variant: "body", tone: "default", truncate: false },
});

export type TextVariant = NonNullable<VariantProps<typeof textVariants>["variant"]>;
export type TextTone = NonNullable<VariantProps<typeof textVariants>["tone"]>;

/** The elements Text may render as: a paragraph, a run inside one, or the text-bearing part of a list or form. */
export type TextElement =
  | "p"
  | "span"
  | "div"
  | "label"
  | "strong"
  | "em"
  | "small"
  | "time"
  | "li"
  | "dt"
  | "dd"
  | "figcaption"
  | "legend";

export type TextProps<T extends TextElement = "p"> = {
  as?: T;
  /** The size and weight: `body` unless set. */
  variant?: TextVariant;
  /** The colour: `default` keeps the colour around it; `muted` for secondary text, `danger` for an error, `success` for a
   * done state. */
  tone?: TextTone;
  /** One line, cut with an ellipsis when it runs out of room. */
  truncate?: boolean;
} & Omit<React.ComponentProps<T>, "as" | "color">;

/** App copy at one of the six sizes, in one of the tones. A `p` unless `as` says otherwise. */
export function Text<T extends TextElement = "p">({ as, variant, tone, truncate, className, ...props }: TextProps<T>) {
  const Component = (as ?? "p") as React.ElementType;
  return <Component data-slot="text" className={cn(textVariants({ variant, tone, truncate }), className)} {...props} />;
}

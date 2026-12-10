import { recipe } from "./recipe.js";
import type { TextTone, TextVariant } from "../layout-props.js";

// One type scale for app copy (design#75): Text and Heading share it (components/text.tsx).
export const textVariants = recipe("", {
  variants: {
    variant: {
      title: "font-semibold text-2xl tracking-tight",
      headline: "font-semibold text-lg",
      body: "text-sm",
      callout: "font-medium text-sm",
      footnote: "text-xs",
      caption: "font-medium text-xs",
    } satisfies Record<TextVariant, string>,
    tone: {
      default: "",
      muted: "text-muted-foreground",
      danger: "text-destructive",
      success: "text-success",
    } satisfies Record<TextTone, string>,
    truncate: {
      true: "truncate",
      false: "",
    },
  },
  defaultVariants: { variant: "body", tone: "default", truncate: false },
});

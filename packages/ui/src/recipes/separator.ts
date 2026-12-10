import { recipe } from "./recipe.js";

// A hairline in the border colour, across its container or down it: Radix sets data-orientation's flag.
export const separatorVariants = recipe(
  "shrink-0 bg-border data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch",
);

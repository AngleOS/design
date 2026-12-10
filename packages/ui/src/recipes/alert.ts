import { recipe } from "./recipe.js";

export const alertVariants = recipe(
  "grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-lg border p-3 text-left text-sm has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] has-[>svg]:gap-x-2 [&>svg]:size-4 [&>svg]:translate-y-0.5",
  {
    variants: {
      variant: {
        destructive: "border-destructive/50 [&>svg]:text-destructive",
        caution: "border-caution/50 [&>svg]:text-caution",
        info: "[&>svg]:text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  },
);

// An alert's title and description sit in the second column, beside its icon.
export const alertTitleVariants = recipe("col-start-2 font-medium");

export const alertDescriptionVariants = recipe(
  "col-start-2 grid justify-items-start gap-2 [&_a]:underline [&_a]:underline-offset-4",
);

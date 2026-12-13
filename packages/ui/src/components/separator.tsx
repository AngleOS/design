"use client";

import { Separator as SeparatorPrimitive } from "radix-ui";
import type * as React from "react";
import { cn } from "../lib/utils.js";
import { separatorVariants } from "../recipes/separator.js";

/** A separator's visual treatment: a 1 px hairline (`line`) or a framed 45-degree diagonal hatch rule (`hatch`). */
export type SeparatorVariant = "line" | "hatch";

export interface SeparatorProps extends React.ComponentProps<typeof SeparatorPrimitive.Root> {
  /** Visual treatment: a 1 px hairline (`line`, default) or a 45-degree diagonal hatch bar (`hatch`). */
  variant?: SeparatorVariant;
}

const hatchClasses =
  "shrink-0 bg-hatch border-border data-horizontal:h-2 data-horizontal:w-full data-horizontal:border-y data-vertical:w-2 data-vertical:self-stretch data-vertical:border-x";

function Separator({
  className,
  orientation = "horizontal",
  decorative = true,
  variant = "line",
  ...props
}: SeparatorProps) {
  return (
    <SeparatorPrimitive.Root
      data-slot="separator"
      data-variant={variant}
      decorative={decorative}
      orientation={orientation}
      className={cn(variant === "hatch" ? hatchClasses : separatorVariants(), className)}
      {...props}
    />
  );
}

export { Separator };

import type { VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";
import { cn } from "../lib/utils.js";
import { badgeVariants } from "../recipes/badge.js";
import { Haptic } from "./haptic.js";

function Badge({
  className,
  variant = "default",
  asChild = false,
  haptics,
  children,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean; haptics?: boolean }) {
  const Comp = asChild ? Slot.Root : "span";
  // Only an interactive badge (asChild, e.g. a link) takes a row haptic under level="all" or haptics={true}.
  const haptic = asChild && haptics !== false && <Haptic key="haptic" kind="row" enabled={haptics} />;

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    >
      {!haptic ? children : [<Slot.Slottable key="children">{children}</Slot.Slottable>, haptic]}
    </Comp>
  );
}

export { Badge, badgeVariants };

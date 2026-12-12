import type { VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";
import { cn } from "../lib/utils.js";
import { buttonVariants } from "../recipes/button.js";
import { Haptic } from "./haptic.js";

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  haptics,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    // A light haptic on a tap (Haptic): off by default, on under `HapticsProvider level="all"` or `haptics={true}`.
    haptics?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";
  // Over the same 44 px as the ::after hit area; with asChild, inside the element given (a link).
  const haptic = haptics !== false && (
    <Haptic
      key="haptic"
      kind="control"
      enabled={haptics}
      className="pointer-coarse:inset-[min(0px,calc((100%-2.75rem)/2))]"
    />
  );

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {!haptic ? (
        children
      ) : asChild ? (
        [<Slot.Slottable key="children">{children}</Slot.Slottable>, haptic]
      ) : (
        <>
          {children}
          {haptic}
        </>
      )}
    </Comp>
  );
}

export { Button, buttonVariants };

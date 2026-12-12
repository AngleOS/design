"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { Slot, Toggle as TogglePrimitive } from "radix-ui";
import type * as React from "react";
import { pressControl } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import { Haptic } from "./haptic.js";

const toggleVariants = cva(
  [
    pressControl,
    "group/toggle relative inline-flex items-center justify-center gap-1 rounded-lg text-sm font-medium whitespace-nowrap outline-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-pressed:bg-muted data-[state=on]:bg-muted dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 pointer-coarse:after:absolute pointer-coarse:after:inset-[min(0px,calc((100%-2.75rem)/2))]",
  ],
  {
    variants: {
      variant: {
        default: "bg-transparent",
        outline: "border border-input bg-transparent hover:bg-muted",
      },
      size: {
        default:
          "h-(--control) min-w-(--control) px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        sm: "h-7 min-w-7 pointer-coarse:min-h-11 pointer-coarse:min-w-11 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-(--control-lg) min-w-(--control-lg) px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

// The haptic overlay covers the same 44 px a touch screen's ::after hit area does.
const hitArea = "pointer-coarse:inset-[min(0px,calc((100%-2.75rem)/2))]";

function Toggle({
  className,
  variant = "default",
  size = "default",
  haptics,
  children,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> &
  VariantProps<typeof toggleVariants> & {
    // A haptic as it turns on or off (Haptic): on by default, off with `haptics={false}` or `level="off"`; with asChild, inside the element given.
    haptics?: boolean;
  }) {
  const haptic = haptics !== false && (
    <Haptic key="haptic" kind="selection" enabled={haptics} className={hitArea} />
  );
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    >
      {!haptic ? (
        children
      ) : props.asChild ? (
        [<Slot.Slottable key="children">{children}</Slot.Slottable>, haptic]
      ) : (
        <>
          {children}
          {haptic}
        </>
      )}
    </TogglePrimitive.Root>
  );
}

export { Toggle, toggleVariants };

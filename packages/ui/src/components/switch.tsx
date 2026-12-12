"use client";

import { Switch as SwitchPrimitive } from "radix-ui";
import type * as React from "react";
import { pressControl } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import { Haptic } from "./haptic.js";

function Switch({
  className,
  size = "default",
  haptics,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: "sm" | "default";
  // A haptic as it flips (Haptic): on by default (`level="selection"` or `"all"`), off with `haptics={false}` or `level="off"`.
  haptics?: boolean;
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        pressControl,
        "peer group/switch relative inline-flex shrink-0 items-center rounded-full border border-transparent outline-none group-has-[:focus-visible]/field-label:border-transparent group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 pointer-coarse:after:inset-y-[calc((100%-2.75rem)/2)] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[size=default]:h-[18.4px] data-[size=default]:w-[32px] data-[size=sm]:h-[14px] data-[size=sm]:w-[24px] dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:bg-primary data-unchecked:bg-muted-foreground/80 dark:data-unchecked:bg-input/80 data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block rounded-full bg-background ring-0 transition-transform group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 group-data-[size=default]/switch:data-checked:translate-x-[calc(100%-2px)] group-data-[size=sm]/switch:data-checked:translate-x-[calc(100%-2px)] dark:data-checked:bg-primary-foreground group-data-[size=default]/switch:data-unchecked:translate-x-0 group-data-[size=sm]/switch:data-unchecked:translate-x-0 dark:data-unchecked:bg-foreground"
      />
      {/* Over the switch's whole hit area, its ::after. */}
      {haptics !== false && (
        <Haptic
          kind="selection"
          enabled={haptics}
          className="-inset-x-3 -inset-y-2 pointer-coarse:inset-y-[calc((100%-2.75rem)/2)]"
        />
      )}
    </SwitchPrimitive.Root>
  );
}

export { Switch };

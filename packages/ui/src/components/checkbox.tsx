"use client";

import { CheckIcon } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type * as React from "react";
import { pressControl } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import { Haptic } from "./haptic.js";

function Checkbox({
  className,
  haptics,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root> & {
  // A selection haptic as it checks or unchecks (Haptic): on by default, off with `haptics={false}` or `level="off"`.
  haptics?: boolean;
}) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        pressControl,
        "peer relative flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input outline-none group-has-disabled/field:opacity-50 group-has-[:focus-visible]/field-label:ring-0 group-has-[:focus-visible]/field-label:not-data-checked:border-input after:absolute after:-inset-x-3 after:-inset-y-2 pointer-coarse:after:inset-[calc((100%-2.75rem)/2)] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground group-has-[:focus-visible]/field-label:data-checked:border-primary dark:data-checked:bg-primary",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none [&>svg]:size-3.5"
      >
        <CheckIcon />
      </CheckboxPrimitive.Indicator>
      {/* Over the checkbox's whole hit area, its ::after. */}
      {haptics !== false && (
        <Haptic
          kind="selection"
          enabled={haptics}
          className="-inset-x-3 -inset-y-2 pointer-coarse:inset-[calc((100%-2.75rem)/2)]"
        />
      )}
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };

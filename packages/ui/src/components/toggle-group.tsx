"use client";

import type { VariantProps } from "class-variance-authority";
import { Slot, ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import * as React from "react";
import { cn } from "../lib/utils.js";
import { Haptic } from "./haptic.js";
import { toggleVariants } from "./toggle.js";

const ToggleGroupContext = React.createContext<
  VariantProps<typeof toggleVariants> & {
    spacing?: number;
    orientation?: "horizontal" | "vertical";
    haptics?: boolean;
  }
>({
  size: "default",
  variant: "default",
  spacing: 2,
  orientation: "horizontal",
});

// The haptic overlay covers the same 44 px a touch screen's ::after hit area does.
const hitArea = "pointer-coarse:inset-[min(0px,calc((100%-2.75rem)/2))]";

// The gaps a class can set, so server-rendered markup carries no style attribute for a strict Content-Security-Policy
// (no 'unsafe-inline') to block. Any other spacing falls back to the --gap property.
const gapClasses: Record<number, string> = {
  0: "gap-0",
  0.5: "gap-0.5",
  1: "gap-1",
  1.5: "gap-1.5",
  2: "gap-2",
  3: "gap-3",
  4: "gap-4",
};

function ToggleGroup({
  className,
  variant,
  size,
  spacing = 2,
  orientation = "horizontal",
  haptics,
  style,
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root> &
  VariantProps<typeof toggleVariants> & {
    spacing?: number;
    orientation?: "horizontal" | "vertical";
    haptics?: boolean;
  }) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      data-orientation={orientation}
      // Radix's roving focus sets `outline: none` in a style attribute; undefined overrides it, and outline-none below
      // keeps the outline off.
      style={
        { outline: undefined, ...(gapClasses[spacing] ? undefined : { "--gap": spacing }), ...style } as React.CSSProperties
      }
      className={cn(
        "group/toggle-group flex w-fit flex-row items-center rounded-lg outline-none",
        gapClasses[spacing] ?? "gap-[--spacing(var(--gap))]",
        "data-[size=sm]:rounded-[min(var(--radius-md),10px)] data-vertical:flex-col data-vertical:items-stretch",
        className,
      )}
      {...props}
    >
      <ToggleGroupContext.Provider value={{ variant, size, spacing, orientation, haptics }}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  );
}

function ToggleGroupItem({
  className,
  children,
  variant = "default",
  size = "default",
  haptics,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item> &
  VariantProps<typeof toggleVariants> & {
    haptics?: boolean;
  }) {
  const context = React.useContext(ToggleGroupContext);
  const resolvedHaptics = haptics ?? context.haptics;
  const haptic = resolvedHaptics !== false && (
    <Haptic key="haptic" kind="selection" enabled={resolvedHaptics} className={hitArea} />
  );

  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      data-variant={context.variant || variant}
      data-size={context.size || size}
      data-spacing={context.spacing}
      className={cn(
        "shrink-0 group-data-[spacing=0]/toggle-group:rounded-none group-data-[spacing=0]/toggle-group:px-2 focus:z-10 focus-visible:z-10 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-end]:pr-1.5 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-start]:pl-1.5 group-data-horizontal/toggle-group:data-[spacing=0]:first:rounded-l-lg group-data-vertical/toggle-group:data-[spacing=0]:first:rounded-t-lg group-data-horizontal/toggle-group:data-[spacing=0]:last:rounded-r-lg group-data-vertical/toggle-group:data-[spacing=0]:last:rounded-b-lg group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:border-l-0 group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:border-t-0 group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-l group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-t",
        toggleVariants({
          variant: context.variant || variant,
          size: context.size || size,
        }),
        className,
      )}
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
    </ToggleGroupPrimitive.Item>
  );
}

export { ToggleGroup, ToggleGroupItem };

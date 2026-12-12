"use client";

import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import * as React from "react";
import { pressControl } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import { Haptic } from "./haptic.js";

const RadioGroupContext = React.createContext<{ haptics?: boolean; value?: string | null }>({});

function RadioGroup({
  className,
  haptics,
  value,
  defaultValue,
  onValueChange,
  children,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root> & {
  // Selection haptic for items in this group: on by default, off with `haptics={false}` or `level="off"`.
  haptics?: boolean;
}) {
  const [internal, setInternal] = React.useState(defaultValue);
  const current = value !== undefined ? value : internal;
  return (
    <RadioGroupPrimitive.Root
      data-slot="radio-group"
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        setInternal(next);
        onValueChange?.(next);
      }}
      className={cn("grid w-full gap-2", className)}
      {...props}
    >
      <RadioGroupContext value={{ haptics, value: current }}>{children}</RadioGroupContext>
    </RadioGroupPrimitive.Root>
  );
}

function RadioGroupItem({
  className,
  haptics,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item> & {
  // A selection haptic when picked (Haptic): on by default, off with `haptics={false}` or `level="off"`.
  haptics?: boolean;
}) {
  const context = React.useContext(RadioGroupContext);
  const resolvedHaptics = haptics ?? context.haptics;
  const silent = context.value !== undefined && context.value === props.value;
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-group-item"
      className={cn(
        pressControl,
        "group/radio-group-item peer relative flex aspect-square size-4 shrink-0 rounded-full border border-input outline-none group-has-[:focus-visible]/field-label:ring-0 group-has-[:focus-visible]/field-label:not-data-checked:border-input after:absolute after:-inset-x-3 after:-inset-y-2 pointer-coarse:after:inset-[calc((100%-2.75rem)/2)] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground group-has-[:focus-visible]/field-label:data-checked:border-primary dark:data-checked:bg-primary",
        className,
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator
        data-slot="radio-group-indicator"
        className="flex size-4 items-center justify-center"
      >
        <span className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground" />
      </RadioGroupPrimitive.Indicator>
      {/* Over the radio's whole hit area, its ::after; the already-picked one stays silent. */}
      {resolvedHaptics !== false && (
        <Haptic
          kind="selection"
          enabled={resolvedHaptics}
          silent={silent}
          className="-inset-x-3 -inset-y-2 pointer-coarse:inset-[calc((100%-2.75rem)/2)]"
        />
      )}
    </RadioGroupPrimitive.Item>
  );
}

export { RadioGroup, RadioGroupItem };

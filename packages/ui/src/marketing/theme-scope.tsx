"use client";

import { type ReactNode, useState } from "react";
import { SegmentedControl } from "../components/segmented-control.js";
import { VStack } from "../components/stack.js";
import { cn } from "../lib/utils.js";

export interface ScopeTheme<T extends string = string> {
  value: T;
  /** The segment's label. */
  label: ReactNode;
  /** The class that applies the theme's tokens to a subtree: a brand's colourway class, `dark`, or none. */
  className?: string;
}

export interface ThemeScopeProps<T extends string = string> {
  /** Names the choice for a screen reader (the SegmentedControl's `aria-label`). */
  label: string;
  /** The themes to pick from, in order. */
  themes: readonly ScopeTheme<T>[];
  /** The theme picked first (defaults to the first). */
  defaultValue?: T;
  /** What the picked theme applies to: any components, a DeviceFrame around a sample app. */
  children: ReactNode;
  className?: string;
}

// Re-themes one part of a page, to show it in another brand's colours: a SegmentedControl, and below it the children
// inside the picked theme's class, whose tokens the components under it read. Its ground, text and font are set again
// here, as the page's were resolved above it. The ground and text change colour over 200 ms, at once under reduced
// motion.
export function ThemeScope<T extends string = string>({
  label,
  themes,
  defaultValue,
  children,
  className,
}: ThemeScopeProps<T>) {
  const [value, setValue] = useState<T | undefined>(defaultValue ?? themes[0]?.value);
  // A pick no longer among the themes falls back to the first, in the control as in the scope.
  const theme = themes.find((t) => t.value === value) ?? themes[0];
  return (
    <VStack data-slot="theme-scope" gap="md" className={className}>
      {theme && (
        <SegmentedControl
          label={label}
          value={theme.value}
          onValueChange={setValue}
          segments={themes}
          className="self-start"
        />
      )}
      <div
        data-slot="theme-scope-content"
        data-theme={theme?.value}
        className={cn(
          "bg-background font-sans text-foreground transition-colors duration-200 motion-reduce:transition-none",
          theme?.className,
        )}
      >
        {children}
      </div>
    </VStack>
  );
}

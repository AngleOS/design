"use client";

import { Moon, Sun } from "lucide-react";
import type { ComponentProps } from "react";
import { useColorScheme } from "../hooks/use-color-scheme.js";
import type { ColorSchemeDefault } from "../lib/color-scheme.js";
import { cn } from "../lib/utils.js";
import { IconAction } from "./icon-action.js";

type Props = Omit<ComponentProps<typeof IconAction>, "label" | "children"> & {
  /** The page's colorSchemeScript default: with "system" it follows the OS until the user picks. */
  defaultScheme?: ColorSchemeDefault;
};

// The glyphs cross-fade, with no motion where the user asked for less. Which one shows follows the `.dark` class, not
// React, so a page the head script made dark shows the sun from the first paint, before hydration.
const glyph = "transition-opacity duration-150 motion-reduce:transition-none";

// Light or dark in one tap: the glyph of the scheme it switches to, a moon on a light page and a sun on a dark one, in
// the muted foreground at rest. It's an IconAction, so it names itself in a tooltip and is 44 px across on touch.
export function ColorSchemeToggle({ defaultScheme, className, onClick, ...props }: Props) {
  const { scheme, setScheme } = useColorScheme({ defaultScheme });
  const next = scheme === "dark" ? "light" : "dark";
  return (
    <IconAction
      label={`Switch to ${next} theme`}
      className={cn("text-muted-foreground", className)}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) setScheme(next);
      }}
      {...props}
    >
      <Moon aria-hidden className={cn(glyph, "dark:opacity-0")} />
      <Sun aria-hidden className={cn(glyph, "absolute opacity-0 dark:opacity-100")} />
    </IconAction>
  );
}

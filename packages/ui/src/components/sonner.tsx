"use client";

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { useSyncExternalStore } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useIsMobileFromFirstRender, useIsShort } from "../hooks/use-mobile.js";

// Below the row a phone page usually starts with: a top bar, or a sub-page's way back (1rem padding and a 2.75rem
// link). An app whose top row is another height passes its own offset and mobileOffset.
const belowTopBar = { top: "calc(var(--safe-top) + 4rem)" };

/**
 * Sonner's toaster in the theme's popover colours. It knows only light and dark, so it follows the `.dark` class on
 * `<html>` (the theming contract's dark mode) unless given a `theme`. At the bottom of a phone toasts would cover a
 * composer or a form's Save (angle-ai#4899), so on a narrow or short screen they show at the top, below the top bar.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const dark = useDarkClass();
  const narrow = useIsMobileFromFirstRender();
  const short = useIsShort();
  const phone = narrow || short;

  return (
    <Sonner
      theme={dark ? "dark" : "light"}
      className="toaster group"
      position={phone ? "top-center" : "bottom-right"}
      // Sonner's own phone breakpoint is 600px: on a wider phone, offset applies.
      offset={phone ? belowTopBar : undefined}
      mobileOffset={belowTopBar}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as CSSProperties
      }
      {...props}
    />
  );
};

function useDarkClass(): boolean {
  return useSyncExternalStore(subscribeToClass, isDark, () => false);
}

function isDark(): boolean {
  return document.documentElement.classList.contains("dark");
}

function subscribeToClass(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

export { Toaster };
export { toast } from "sonner";

"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  applyColorScheme,
  type ColorScheme,
  chosenColorScheme,
  type ColorSchemeDefault,
  COLOR_SCHEME_STORAGE_KEY,
  currentColorScheme,
  darkSchemeQuery,
  resolveColorScheme,
  saveColorScheme,
  syncThemeColor,
} from "../lib/color-scheme.js";

// The class on <html> is the truth: colorSchemeScript set it before first paint, and every toggle, tab and the OS
// change it there, so each component using this hook shows the same scheme.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

// The page's scheme and a setter that applies and remembers the user's choice. It doesn't apply anything on mount:
// colorSchemeScript(defaultScheme) in <head> has. With "system", it follows the OS live until the user picks.
export function useColorScheme({ defaultScheme = "light" }: { defaultScheme?: ColorSchemeDefault } = {}) {
  const scheme = useSyncExternalStore(subscribe, currentColorScheme, () =>
    defaultScheme === "dark" ? "dark" : "light",
  );

  useEffect(() => {
    syncThemeColor();
    const query = defaultScheme === "system" ? darkSchemeQuery() : null;
    const followSystem = () => {
      if (!chosenColorScheme()) applyColorScheme(query?.matches ? "dark" : "light");
    };
    // A choice made in another tab.
    const followStorage = (event: StorageEvent) => {
      if (event.key === COLOR_SCHEME_STORAGE_KEY || event.key === null) {
        applyColorScheme(resolveColorScheme(defaultScheme));
      }
    };
    query?.addEventListener("change", followSystem);
    window.addEventListener("storage", followStorage);
    return () => {
      query?.removeEventListener("change", followSystem);
      window.removeEventListener("storage", followStorage);
    };
  }, [defaultScheme]);

  const setScheme = useCallback((next: ColorScheme) => {
    saveColorScheme(next);
    applyColorScheme(next);
  }, []);

  return { scheme, setScheme };
}

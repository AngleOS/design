"use client";

import { useEffect } from "react";
import { visibleLayout } from "../lib/visible-layout.js";

/**
 * Publishes `--visible-height`, `--keyboard-inset`, and `--sheet-safe-bottom` on `document.documentElement` so
 * fixed composers, scroll containers, and bottom sheets stay above the software keyboard on iOS Safari.
 *
 * iOS Safari keeps the layout viewport (and `100dvh`) at full height when the keyboard opens and pans the page instead
 * (Android Chrome resizes the layout viewport when `interactiveWidget: "resizes-content"` is set). Rapid `visualViewport`
 * scroll/resize events are coalesced per animation frame and unchanged rounded values are skipped.
 */
export function VisibleViewport(): null {
  useEffect(() => {
    const visible = window.visualViewport;
    if (!visible) return;
    const root = document.documentElement;
    let lastVisibleHeight = "";
    let lastKeyboardInset = "";
    let lastSheetSafeBottom = "";
    let frame = 0;

    const setIfChanged = (name: string, value: string, prev: string) => {
      if (value === prev) return prev;
      root.style.setProperty(name, value);
      return value;
    };

    const clear = () => {
      if (lastVisibleHeight !== "") {
        root.style.removeProperty("--visible-height");
        lastVisibleHeight = "";
      }
      if (lastKeyboardInset !== "") {
        root.style.removeProperty("--keyboard-inset");
        lastKeyboardInset = "";
      }
      if (lastSheetSafeBottom !== "") {
        root.style.removeProperty("--sheet-safe-bottom");
        lastSheetSafeBottom = "";
      }
    };

    const apply = () => {
      const layout = visibleLayout(window.innerHeight, visible);
      if (!layout) {
        clear();
        return;
      }
      lastVisibleHeight = setIfChanged("--visible-height", layout.visibleHeight, lastVisibleHeight);
      lastKeyboardInset = setIfChanged("--keyboard-inset", layout.keyboardInset, lastKeyboardInset);
      lastSheetSafeBottom = setIfChanged("--sheet-safe-bottom", layout.sheetSafeBottom, lastSheetSafeBottom);
    };

    // Coalesce rapid visualViewport resize/scroll events (60/120 Hz momentum scroll) into one animation frame.
    const schedule = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        apply();
      });
    };

    apply();
    visible.addEventListener("resize", schedule);
    visible.addEventListener("scroll", schedule);
    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      visible.removeEventListener("resize", schedule);
      visible.removeEventListener("scroll", schedule);
      clear();
    };
  }, []);
  return null;
}

"use client";

import * as React from "react";
import { MAIN_COLUMN_ID } from "../lib/main-column.js";

/**
 * Whether the page column's content is at least minRem wide, for what a container query can't decide alone, such as
 * which slot a node renders in: beside the docked sidebar the column is far narrower than the viewport. Outside a
 * PageColumn (or an element with id MAIN_COLUMN_ID) the viewport is the column. Until it's measured it assumes so, as
 * the server must, so what that lays out beside the page also hides by a container query.
 */
export function useMainColumnAtLeast(minRem: number): boolean {
  const [widthRem, setWidthRem] = React.useState<number>();
  React.useEffect(() => {
    const root = document.documentElement;
    const column = document.getElementById(MAIN_COLUMN_ID) ?? root;
    let widthPx: number | undefined;
    const measure = () => {
      if (widthPx === undefined) return;
      const rem = Number.parseFloat(getComputedStyle(root).fontSize) || 16;
      setWidthRem(widthPx / rem);
    };
    const resizes = new ResizeObserver(([entry]) => {
      if (!entry) return;
      widthPx = entry.contentRect.width;
      measure();
    });
    // An app's text size, set by a class or data-text-size on the root, scales the rem, and with it what a container
    // query in rem means, without resizing the column.
    const textSizes = new MutationObserver(measure);
    resizes.observe(column);
    textSizes.observe(root, { attributeFilter: ["class", "data-text-size"] });
    return () => {
      resizes.disconnect();
      textSizes.disconnect();
    };
  }, []);
  return widthRem === undefined || widthRem >= minRem;
}

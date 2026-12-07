"use client";

import { useEffect } from "react";

const property = "--visible-height";

// Active consumers publish it; the last one to unmount takes it away.
let users = 0;

// iOS Safari keeps the layout viewport, and with it 100dvh, at full height when the keyboard opens: the keyboard
// covers the bottom of the page, and Safari pans the page down to show the focused input. Publishing the visual
// viewport's height lets dialogs and full-height layouts stay above the keyboard and scroll back to the top Safari
// panned away from.
export function useVisibleHeight(): void {
  useEffect(() => {
    const visible = window.visualViewport;
    if (!visible) return;
    const root = document.documentElement;
    users++;
    const update = () => {
      // Pinch zoom shrinks the visual viewport too, and the page should keep its size then.
      if (Math.abs(visible.scale - 1) > 0.01) {
        root.style.removeProperty(property);
        return;
      }
      root.style.setProperty(property, `${visible.height}px`);
      if (visible.offsetTop > 0) window.scrollTo(0, 0);
    };
    update();
    visible.addEventListener("resize", update);
    visible.addEventListener("scroll", update);
    return () => {
      visible.removeEventListener("resize", update);
      visible.removeEventListener("scroll", update);
      users--;
      if (users === 0) root.style.removeProperty(property);
    };
  }, []);
}

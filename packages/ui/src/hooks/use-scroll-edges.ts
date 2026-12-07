"use client";

import type * as React from "react";
import { useEffect, useState } from "react";

// Whether a sideways scroller has more to show on each side; rechecked on scroll and when it or its content resizes.
export function useScrollEdges(scroller: React.RefObject<HTMLElement | null>) {
  const [edges, setEdges] = useState({ left: false, right: false });

  function update() {
    const el = scroller.current;
    if (!el) return;
    const left = el.scrollLeft > 0;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }

  useEffect(() => {
    update();
    const el = scroller.current;
    if (!el) return;
    const observer = new ResizeObserver(update);
    for (const box of [el, ...el.children]) observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return { ...edges, update };
}

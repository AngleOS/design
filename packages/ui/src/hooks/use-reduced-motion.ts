"use client";

import { useSyncExternalStore } from "react";

const reducedMotion = "(prefers-reduced-motion: reduce)";

// useReducedMotion tells whether the visitor asked for reduced motion, and follows the system setting as it changes.
// The server renders with motion on (false), matching the CSS default.
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, getServerSnapshot);
}

// prefersReducedMotion reads the setting now, for event handlers (scrollIntoView, a timer) where a hook can't run.
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && (window.matchMedia?.(reducedMotion)?.matches ?? false);
}

function getServerSnapshot(): boolean {
  return false;
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mql = window.matchMedia(reducedMotion);
  mql?.addEventListener?.("change", onChange);
  return () => mql?.removeEventListener?.("change", onChange);
}

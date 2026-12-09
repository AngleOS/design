"use client";

import { useSyncExternalStore } from "react";

const coarsePointer = "(pointer: coarse)";

// useCoarsePointer tells whether the primary pointer is a finger, and follows it as that changes (a tablet's keyboard
// cover with a trackpad, attached or detached). The server renders for a mouse.
export function useCoarsePointer(): boolean {
  return useSyncExternalStore(subscribe, pointerIsCoarse, () => false);
}

export function pointerIsCoarse(): boolean {
  return window.matchMedia(coarsePointer).matches;
}

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(coarsePointer);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

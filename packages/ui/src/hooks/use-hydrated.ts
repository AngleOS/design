"use client";

import { useSyncExternalStore } from "react";

// Whether the component has hydrated: false on the server and while React hydrates it, as the server rendered it, then
// true. What only the browser knows, read from a context above a Suspense boundary that streams in, can arrive before
// React hydrates the boundary, which must still render the server's HTML first.
export function useHydrated(): boolean {
  return useSyncExternalStore(neverChanges, () => true, () => false);
}

function neverChanges(): () => void {
  return () => {};
}

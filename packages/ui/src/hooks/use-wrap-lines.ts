"use client";

import { useCallback, useSyncExternalStore } from "react";

const phone = "(max-width: 639px)";
const listeners = new Set<() => void>();
// The choice, per key, when the browser refuses to store it (a private window): it lasts as long as the page.
const unstored = new Map<string, boolean>();

/**
 * Whether code wraps its long lines: one choice for every view of code that reads the same storageKey (an editor and
 * a diff of the same files, say), kept per browser in localStorage. A phone's pane is too narrow to pan sideways
 * through every long line, so wrap starts on below sm (640 px) until the user picks. The server renders lines
 * unwrapped.
 */
export function useWrapLines(storageKey: string): [wrapped: boolean, setWrapped: (wrapped: boolean) => void] {
  const wrapped = useSyncExternalStore(
    subscribe,
    () => wrapLines(storageKey),
    () => false,
  );
  const setWrapped = useCallback((next: boolean) => setWrapLines(storageKey, next), [storageKey]);
  return [wrapped, setWrapped];
}

function wrapLines(key: string): boolean {
  try {
    const stored = localStorage.getItem(key);
    if (stored === "on" || stored === "off") return stored === "on";
  } catch {
    const choice = unstored.get(key);
    if (choice !== undefined) return choice;
  }
  return typeof window.matchMedia === "function" && window.matchMedia(phone).matches;
}

function setWrapLines(key: string, wrapped: boolean) {
  try {
    localStorage.setItem(key, wrapped ? "on" : "off");
  } catch {
    unstored.set(key, wrapped);
  }
  for (const onChange of listeners) onChange();
}

// The storage event brings a choice made in another tab.
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

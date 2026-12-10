"use client";

import { useKeyboardEngine } from "./use-keyboard.js";

/**
 * Publishes `--visible-height` (and the rest of what the keyboard engine publishes) while mounted. Kept for the apps
 * that call it; it is `useKeyboardEngine` by its older name, and writes nothing of its own: the engine is the one
 * writer, so a dialog closing never takes the property away from something else still using it, and nothing resets the
 * scroll Safari pans to show the caret.
 */
export function useVisibleHeight(): void {
  useKeyboardEngine();
}

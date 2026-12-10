"use client";

import { useKeyboardEngine } from "../hooks/use-keyboard.js";

/**
 * Runs the keyboard engine (`useKeyboardEngine`) while mounted. Every text field, dialog, sheet and the command box
 * start it on their own now, so an app no longer needs this; one that still mounts it keeps working, and the engine
 * keeps publishing for as long as it is mounted, which a page-level layout that reads `--keyboard-inset` before any
 * field mounts may want.
 */
export function VisibleViewport(): null {
  useKeyboardEngine();
  return null;
}

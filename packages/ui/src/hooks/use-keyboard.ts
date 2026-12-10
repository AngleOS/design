"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  type KeyboardState,
  keyboardSnapshot,
  serverKeyboardSnapshot,
  startKeyboard,
  subscribeKeyboard,
} from "../lib/keyboard.js";

/**
 * Runs the keyboard engine (lib/keyboard.ts) while the component is mounted: `--visible-height`, `--visible-top`,
 * `--keyboard-inset` and `--sheet-safe-bottom` on `<html>`, and the focused text field brought into view once the
 * keyboard is up. Every text field, dialog, sheet and the command box call it, so an app needs nothing of its own.
 */
export function useKeyboardEngine(): void {
  useEffect(() => startKeyboard(), []);
}

/**
 * The software keyboard as the engine last measured it: whether it is open, how far it reaches up from the layout
 * viewport's bottom, and the visible viewport's height and pan, in CSS pixels. Runs the engine while mounted. The
 * server renders it closed.
 */
export function useKeyboard(): KeyboardState {
  useKeyboardEngine();
  return useSyncExternalStore(subscribeKeyboard, keyboardSnapshot, serverKeyboardSnapshot);
}

// How this browser can give a haptic, read when asked: Android Chrome has navigator.vibrate, and iOS Safari, which
// has no vibrate, plays its one fixed tick when a finger toggles an <input type="checkbox" switch> or taps its <label>
// (Safari 17.4 on). Since iOS 26.5 the tap must be real: a label.click() from script is silent (WebKit PR 65327), so
// the tick needs a label under the finger, which Haptic lays over its control.

export type HapticEffect = "selection" | "light" | "success" | "error";
export type HapticMode = "tick" | "vibrate";
export type HapticsLevel = "selection" | "all" | "off";

// Plain pulses of 10 to 25 ms: shorter ones, or patterns that pulse-width-modulate a strength, many phone motors drop.
export const hapticPatterns: Record<HapticEffect, number | number[]> = {
  selection: 10,
  light: 15,
  success: [15, 60, 25],
  error: [25, 40, 25, 40, 25],
};

export const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
export const coarsePointerQuery = "(pointer: coarse)";

// null where nothing plays: on the server, under reduced motion, on a desktop (a mouse, or Safari on a Mac, whose
// switch has no tick) and in browsers without either API. Firefox for Android has vibrate but keeps it silent.
export function hapticMode(): HapticMode | null {
  if (typeof window === "undefined" || typeof navigator === "undefined") return null;
  if (matches(reducedMotionQuery)) return null;
  if (switchTicks()) return "tick";
  if (typeof navigator.vibrate === "function" && matches(coarsePointerQuery)) return "vibrate";
  return null;
}

// iPadOS asks for desktop pages as a Mac, so a Mac's user agent with a touch screen is an iPad.
function switchTicks(): boolean {
  return (
    typeof HTMLInputElement !== "undefined" &&
    "switch" in HTMLInputElement.prototype &&
    navigator.maxTouchPoints > 0 &&
    /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)
  );
}

// Chrome blocks vibrate until the page has had a tap, and logs it; a page that hasn't is left alone.
export function vibrate(effect: HapticEffect): boolean {
  if (hapticMode() !== "vibrate") return false;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
  try {
    return navigator.vibrate(hapticPatterns[effect]);
  } catch {
    // A haptic never breaks the action it goes with.
    return false;
  }
}

function matches(query: string): boolean {
  return window.matchMedia?.(query).matches ?? false;
}

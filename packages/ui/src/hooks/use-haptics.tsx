"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import {
  coarsePointerQuery,
  type HapticEffect,
  type HapticMode,
  type HapticsLevel,
  hapticMode,
  reducedMotionQuery,
  vibrate,
} from "../lib/haptics.js";

const HapticsContext = createContext<HapticsLevel>("selection");

export type HapticsProviderProps = {
  /**
   * App-wide haptics dial:
   * - `"selection"` (default with no provider): selection controls and sheet detents/snaps.
   * - `"all"`: adds buttons, icon actions, menu items and rows.
   * - `"off"`: silences everything (a user setting's off switch).
   */
  level?: HapticsLevel;
  /** Backwards-compatible off switch: `enabled={false}` behaves as `level="off"`. */
  enabled?: boolean;
  children: ReactNode;
};

// HapticsProvider sets the app-wide haptics level. Without one, selection controls and sheet detents/snaps play by
// default (`"selection"`), while buttons and rows stay off unless asked for. `level="all"` turns buttons, icon actions,
// menu items and rows on too. `level="off"` or `enabled={false}` silences everything under it.
export function HapticsProvider({ level, enabled, children }: HapticsProviderProps) {
  const resolved: HapticsLevel = enabled === false ? "off" : (level ?? "selection");
  return <HapticsContext value={resolved}>{children}</HapticsContext>;
}

// useHaptics tells how this device gives a haptic, if it does: "tick", iOS's switch tick, which only a finger on a
// Haptic overlay plays; "vibrate", Android's; or null, which the server renders and hydration matches. level is the
// active HapticsProvider level ("selection" by default). play(effect) vibrates on Android, resolved when it is called,
// and does nothing anywhere else: iOS has no haptic a script can play, so a success or failure that arrives later is
// felt on Android only.
export function useHaptics(): {
  mode: HapticMode | null;
  level: HapticsLevel;
  play: (effect: HapticEffect) => void;
} {
  const level = useContext(HapticsContext);
  const enabled = level !== "off";
  const detected = useSyncExternalStore(subscribe, hapticMode, () => null);
  const mode = enabled ? detected : null;
  const play = useCallback(
    (effect: HapticEffect) => {
      if (enabled) vibrate(effect);
    },
    [enabled],
  );
  return useMemo(() => ({ mode, level, play }), [mode, level, play]);
}

const listeners = new Set<() => void>();
let detach: (() => void) | undefined;

function notify() {
  for (const listener of listeners) listener();
}

// Turning reduced motion on, or attaching a tablet's trackpad, changes the answer.
// One shared pair of matchMedia listeners serves every mounted Haptic / useHaptics caller.
function subscribe(onChange: () => void) {
  if (listeners.size === 0) {
    const queries = [reducedMotionQuery, coarsePointerQuery].map((query) => window.matchMedia?.(query));
    for (const query of queries) query?.addEventListener?.("change", notify);
    detach = () => {
      for (const query of queries) query?.removeEventListener?.("change", notify);
      detach = undefined;
    };
  }
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) detach?.();
  };
}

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
  hapticMode,
  reducedMotionQuery,
  vibrate,
} from "../lib/haptics.js";

const HapticsContext = createContext(true);

// HapticsProvider is the app's off switch: a setting that turns haptics off passes enabled={false}, and nothing under
// it vibrates or ticks. Without one, haptics are on wherever a component asks for them.
export function HapticsProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return <HapticsContext value={enabled}>{children}</HapticsContext>;
}

// useHaptics tells how this device gives a haptic, if it does: "tick", iOS's switch tick, which only a finger on a
// Haptic overlay plays; "vibrate", Android's; or null, which the server renders and hydration matches. play(effect)
// vibrates on Android, resolved when it is called, and does nothing anywhere else: iOS has no haptic a script can play,
// so a success or failure that arrives later is felt on Android only.
export function useHaptics(): { mode: HapticMode | null; play: (effect: HapticEffect) => void } {
  const enabled = useContext(HapticsContext);
  const detected = useSyncExternalStore(subscribe, hapticMode, () => null);
  const mode = enabled ? detected : null;
  const play = useCallback(
    (effect: HapticEffect) => {
      if (enabled) vibrate(effect);
    },
    [enabled],
  );
  return useMemo(() => ({ mode, play }), [mode, play]);
}

// Turning reduced motion on, or attaching a tablet's trackpad, changes the answer.
function subscribe(onChange: () => void) {
  const queries = [reducedMotionQuery, coarsePointerQuery].map((query) => window.matchMedia?.(query));
  for (const query of queries) query?.addEventListener?.("change", onChange);
  return () => {
    for (const query of queries) query?.removeEventListener?.("change", onChange);
  };
}

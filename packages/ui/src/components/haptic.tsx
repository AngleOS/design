"use client";

import { useCallback } from "react";
import { useHaptics } from "../hooks/use-haptics.js";
import type { HapticEffect } from "../lib/haptics.js";
import { cn } from "../lib/utils.js";

// A click from a control inside the host (a card's own button) is that control's, not the host's.
const nestedControl =
  "a, button, input, select, textarea, summary, [role=button], [role=checkbox], [role=link], [role=radio], [role=switch]";

// Haptic gives the control it sits in a haptic on a tap: its last child, in a host that is positioned (relative), a
// button, link or ARIA control that isn't, and isn't inside, a <label> of its own making. On Android it vibrates
// effect on the host's click. On iOS it lays a transparent <label> over the host, wired to a hidden
// <input type="checkbox" switch>: the finger lands on the label, Safari flips the switch and ticks, and the label
// hands the click on to the host. A swipe that starts on it still scrolls, as a label is nothing to drag. A mouse,
// trackpad or pencil, or a tap with a modifier key, goes through to the host, so a Cmd-click opens a link's new tab.
// A host holding a control of its own gets no label on iOS, as it would cover that control: no tick there.
// className sizes the overlay when the host's hit area is bigger than its box (Switch's). silent leaves the tap
// without one (the segment already picked). Nothing renders on the server, under reduced motion, under
// HapticsProvider enabled={false}, on a desktop, or on a disabled host.
export function Haptic({
  effect = "light",
  silent = false,
  className,
}: {
  effect?: HapticEffect;
  silent?: boolean;
  className?: string;
}) {
  const { mode, play } = useHaptics();

  const listen = useCallback(
    (marker: HTMLSpanElement | null) => {
      const host = marker?.parentElement;
      if (!host) return;
      const onClick = (event: MouseEvent) => {
        const control = event.target instanceof Element ? event.target.closest(nestedControl) : null;
        if (control && control !== host && host.contains(control)) return;
        play(effect);
      };
      host.addEventListener("click", onClick);
      return () => host.removeEventListener("click", onClick);
    },
    [effect, play],
  );

  if (silent || mode === null) return null;
  if (mode === "vibrate") return <span hidden data-haptic="vibrate" ref={listen} />;
  return (
    <label
      aria-hidden
      data-haptic="tick"
      ref={overlay}
      className={cn("absolute inset-0 z-1 cursor-[inherit] [:disabled>&]:hidden", className)}
    >
      <input
        type="checkbox"
        tabIndex={-1}
        ref={asSwitch}
        className="pointer-events-none absolute size-px opacity-0"
      />
    </label>
  );
}

// React doesn't know the switch attribute yet.
function asSwitch(input: HTMLInputElement | null) {
  input?.setAttribute("switch", "");
}

function overlay(label: HTMLLabelElement | null) {
  const host = label?.parentElement;
  if (!label || !host) return;
  let restore: (() => void) | undefined;

  // A finger on a control inside the host would land on the label and press the host, so while the host holds one
  // (the app may add it later) the label is hidden.
  const stepAside = () => {
    label.hidden = Array.from(host.querySelectorAll(nestedControl)).some((control) => !label.contains(control));
  };
  stepAside();
  const watch = new MutationObserver(stepAside);
  watch.observe(host, { childList: true, subtree: true });

  // The press already landed on the label; without pointer events the release lands on the host, which makes the
  // click the host's own, the browser's trusted one.
  const onPointerDown = (event: PointerEvent) => {
    const modified = event.metaKey || event.ctrlKey || event.altKey || event.shiftKey;
    if (event.pointerType === "touch" && !modified) return;
    restore?.();
    label.style.pointerEvents = "none";
    const lift = () => {
      restore?.();
      // After the click the release makes, which lands on the host.
      setTimeout(() => label.style.removeProperty("pointer-events"));
    };
    restore = () => {
      document.removeEventListener("pointerup", lift, true);
      document.removeEventListener("pointercancel", lift, true);
      restore = undefined;
    };
    document.addEventListener("pointerup", lift, true);
    document.addEventListener("pointercancel", lift, true);
  };

  // Two clicks reach the label: the finger's, then the switch's as it flips. Neither goes further, or the host would
  // take two; the finger's is passed on as one click on the host, after which the label flips the switch and ticks.
  const onClick = (event: MouseEvent) => {
    event.stopPropagation();
    if (event.target === label) host.click();
  };

  label.addEventListener("pointerdown", onPointerDown);
  label.addEventListener("click", onClick);
  return () => {
    watch.disconnect();
    restore?.();
    label.style.removeProperty("pointer-events");
    label.removeEventListener("pointerdown", onPointerDown);
    label.removeEventListener("click", onClick);
  };
}

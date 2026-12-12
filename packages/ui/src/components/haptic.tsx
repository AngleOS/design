"use client";

import { useCallback } from "react";
import { useHaptics } from "../hooks/use-haptics.js";
import type { HapticEffect } from "../lib/haptics.js";
import { type PressKind, pressHaptic, pressHasHaptic } from "../lib/press.js";
import { cn } from "../lib/utils.js";

// A click from a control inside the host (a card's own button) is that control's, not the host's.
const nestedControl =
  "a, button, input, select, textarea, summary, [role=button], [role=checkbox], [role=link], [role=radio], [role=switch]";
const disabled = ":disabled, [aria-disabled=true]";

// Haptic gives the control it sits in a haptic on a tap: its last child, in a host that is positioned (relative), a
// button, link or ARIA control that isn't, and isn't inside, a <label> of its own making. On Android it vibrates
// effect on the host's click. On iOS it lays a transparent <label> over the host, wired to a hidden
// <input type="checkbox" switch>: the finger lands on the label, Safari flips the switch and ticks, and the label
// hands the click on to the host. A swipe that starts on it still scrolls, as a label is nothing to drag. A mouse,
// trackpad or pencil, or a tap with a modifier key, goes through to the host, so a Cmd-click opens a link's new tab.
// A control inside the host (a card's own button) is lifted above the label, so a finger on it is that control's, and
// ticks if it has a Haptic of its own. className sizes the overlay when the host's hit area is bigger than its box
// (Switch's). kind hooks into pressHasHaptic (src/lib/press.ts) so the component's default follows HapticsProvider
// level, and enabled is the component's own haptics prop override. silent leaves the tap without one (the segment
// already picked). Nothing renders on the server, under reduced motion, under HapticsProvider level="off" (or
// enabled={false}), on a desktop, or on a disabled host.
export function Haptic({
  effect,
  kind,
  enabled,
  silent = false,
  className,
}: {
  effect?: HapticEffect;
  kind?: PressKind;
  enabled?: boolean;
  silent?: boolean;
  className?: string;
}) {
  const { mode, level, play } = useHaptics();
  const resolvedEffect = effect ?? (kind ? pressHaptic[kind].effect : "light");
  const active = kind ? pressHasHaptic(kind, level, enabled) : level !== "off" && enabled !== false;

  const listen = useCallback(
    (marker: HTMLSpanElement | null) => {
      const host = marker?.parentElement;
      if (!host) return;
      const onClick = (event: MouseEvent) => {
        if (host.matches(disabled)) return;
        const control = event.target instanceof Element ? event.target.closest(nestedControl) : null;
        if (control && control !== host && host.contains(control)) return;
        play(resolvedEffect);
      };
      host.addEventListener("click", onClick);
      return () => host.removeEventListener("click", onClick);
    },
    [resolvedEffect, play],
  );

  if (silent || !active || mode === null) return null;
  if (mode === "vibrate") return <span hidden data-haptic="vibrate" ref={listen} />;
  return (
    <label
      aria-hidden
      data-haptic="tick"
      ref={overlay}
      className={cn(
        "absolute inset-0 z-1 cursor-[inherit] [:disabled>&]:hidden [[aria-disabled=true]>&]:hidden",
        className,
      )}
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

  // A finger on a control inside the host is that control's, so each one (the app may add it later) is lifted above
  // the label: z-index 2 over the label's 1, and position: relative where it was static, for z-index to take. One
  // already positioned keeps its layout, and one already higher keeps its z-index. Another Haptic's switch is left be.
  const lifted = new Map<HTMLElement, { position?: string; zIndex?: string }>();
  const putBack = (control: HTMLElement) => {
    const was = lifted.get(control);
    lifted.delete(control);
    if (was?.position !== undefined && control.style.position === "relative") control.style.position = was.position;
    if (was?.zIndex !== undefined && control.style.zIndex === "2") control.style.zIndex = was.zIndex;
  };
  const liftControls = () => {
    for (const control of lifted.keys()) if (!host.contains(control)) putBack(control);
    for (const control of host.querySelectorAll<HTMLElement>(nestedControl)) {
      if (lifted.has(control) || control.closest("label[data-haptic]")) continue;
      const computed = getComputedStyle(control);
      const was: { position?: string; zIndex?: string } = {};
      if (computed.position === "static" || !computed.position) {
        was.position = control.style.position;
        control.style.position = "relative";
      }
      const z = Number.parseInt(computed.zIndex, 10);
      if (Number.isNaN(z) || z < 2) {
        was.zIndex = control.style.zIndex;
        control.style.zIndex = "2";
      }
      lifted.set(control, was);
    }
  };
  // The label's z-index and the lifted controls' stay inside the host: otherwise they stack with the page, and a sticky
  // header at z-index 1 scrolled over the host would lose its taps to the label.
  const isolated = getComputedStyle(host).isolation === "isolate";
  if (!isolated) host.style.isolation = "isolate";

  liftControls();
  const watch = new MutationObserver(liftControls);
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
    for (const control of lifted.keys()) putBack(control);
    if (!isolated) host.style.removeProperty("isolation");
    restore?.();
    label.style.removeProperty("pointer-events");
    label.removeEventListener("pointerdown", onPointerDown);
    label.removeEventListener("click", onClick);
  };
}

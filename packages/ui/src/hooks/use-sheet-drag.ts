"use client";

import { type PointerEvent, useCallback, useLayoutEffect, useRef } from "react";
import { pressHasHaptic } from "../lib/press.js";
import {
  type DragSample,
  detentOffsets,
  releaseVelocity,
  rubberBand,
  snapTarget,
} from "../lib/sheet-physics.js";
import { useHaptics } from "./use-haptics.js";

// A height a bottom sheet rests at: its content's own height (`fit`, capped at `large`), half the visible height
// (`medium`), or the tallest a sheet gets, 85% of it (`large`).
export type SheetDetent = "fit" | "medium" | "large";

const detentHeight: Record<SheetDetent, string> = {
  fit: "auto",
  medium: "calc(var(--visible-height,100dvh)*0.5)",
  large: "calc(var(--visible-height,100dvh)*0.85)",
};

// How far a finger on the sheet's body moves before the gesture decides between dragging the sheet and scrolling it.
const slopPx = 8;
// iOS's sheet curve and about its duration (Ionic's iOS sheet modal uses the same curve).
const settleMs = 400;
const settleEasing = "cubic-bezier(0.32, 0.72, 0, 1)";

type Drag = {
  startY: number;
  startOffset: number;
  offset: number;
  offsets: number[];
  // Where the sheet's top may stretch to past its tallest detent: the room above it.
  room: number;
  samples: DragSample[];
};

// useSheetDrag moves a bottom sheet with the finger: down its header, or down its body once the body is scrolled to the
// top, between `detents`, and closes it past the lowest. Past the tallest detent the sheet rubber-bands, and a release
// is projected ahead by its speed before it snaps. The drag is the --sheet-drag offset, which SheetContent adds to its
// lift above the keyboard, so it stays on the compositor (will-change only while it moves), a drag starts from wherever
// the keyboard holds the sheet, and the enter and exit animations, on transform, start from wherever the finger left
// it. While it drags or settles, the sheet's own transition stands in for keyboard-follow's, then hands it back. At rest the sheet takes its detent's height, so every row
// can be scrolled to at any detent.
//
// The header takes pointer events (a mouse can drag it too); the body takes touch events, as only a non-passive
// touchmove can stop a scroll before it starts, and a mouse drag in the body selects text, as it should.
export function useSheetDrag({
  detents,
  defaultDetent,
  onDetentChange,
  bodyDrag,
  haptics,
  close,
}: {
  detents: readonly SheetDetent[];
  defaultDetent?: SheetDetent;
  onDetentChange?: (detent: SheetDetent) => void;
  bodyDrag: boolean;
  /** Selection haptic on detent changes and snaps (Android); on by default, off with `false` or `level="off"`. */
  haptics?: boolean;
  close: () => void;
}) {
  const sheet = useRef<HTMLElement | null>(null);
  const drag = useRef<Drag | null>(null);
  const settling = useRef<(() => void) | null>(null);
  const at = useRef(0);
  const { level, play } = useHaptics();
  const latest = useRef({ detents, defaultDetent, onDetentChange, close, bodyDrag, haptics, level, play });
  useLayoutEffect(() => {
    latest.current = { detents, defaultDetent, onDetentChange, close, bodyDrag, haptics, level, play };
  });

  const rest = useCallback((element: HTMLElement) => {
    const detent = latest.current.detents[at.current] ?? "fit";
    element.style.height = detentHeight[detent];
    element.style.removeProperty("--sheet-drag");
    element.style.willChange = "";
  }, []);

  // A new set of detents (or a resized list) puts the sheet back at a detent it has.
  const detentsKey = detents.join(" ");
  useLayoutEffect(() => {
    if (at.current >= latest.current.detents.length) at.current = 0;
    if (sheet.current && !drag.current && !settling.current) rest(sheet.current);
  }, [detentsKey, rest]);

  // Each detent's height in px, measured by giving the sheet each in turn, then the tallest, which a drag moves within.
  const measure = useCallback((element: HTMLElement) => {
    const heights = latest.current.detents.map((detent) => {
      element.style.height = detentHeight[detent];
      return element.getBoundingClientRect().height;
    });
    const tallest = heights.indexOf(Math.max(...heights));
    element.style.height = detentHeight[latest.current.detents[tallest] ?? "fit"];
    return { offsets: detentOffsets(heights), tallest, height: heights[tallest] ?? 0 };
  }, []);

  const stopSettling = useCallback(() => {
    settling.current?.();
    settling.current = null;
  }, []);

  // begin takes the sheet from wherever it shows, at rest or mid-settle, into a drag at its tallest detent's height.
  const begin = useCallback(
    (y: number, t: number) => {
      const element = sheet.current;
      if (!element) return null;
      stopSettling();
      const shownTop = element.getBoundingClientRect().top;
      element.style.transition = "none";
      element.style.setProperty("--sheet-drag", "0px");
      const { offsets, height } = measure(element);
      const startOffset = shownTop - element.getBoundingClientRect().top;
      const viewport = window.visualViewport?.height ?? window.innerHeight;
      element.style.willChange = "transform";
      element.style.setProperty("--sheet-drag", `${startOffset}px`);
      drag.current = {
        startY: y,
        startOffset,
        offset: startOffset,
        offsets,
        room: Math.max(0, viewport - height),
        samples: [{ y, t }],
      };
      return drag.current;
    },
    [measure, stopSettling],
  );

  const move = useCallback((y: number, t: number) => {
    const current = drag.current;
    const element = sheet.current;
    if (!current || !element) return;
    const raw = current.startOffset + y - current.startY;
    current.offset = raw < 0 ? -rubberBand(-raw, current.room) : raw;
    current.samples.push({ y, t });
    if (current.samples.length > 32) current.samples.shift();
    element.style.setProperty("--sheet-drag", `${current.offset}px`);
  }, []);

  const snapHaptic = useCallback(() => {
    const { haptics: own, level: currentLevel, play: playHaptic } = latest.current;
    if (pressHasHaptic("selection", currentLevel, own)) playHaptic("selection");
  }, []);

  // settle eases the sheet from its drag offset to a detent's, then gives it that detent's height at no offset, which
  // looks the same and lets the body scroll to its end.
  const settle = useCallback(
    (index: number, offsets: readonly number[], moved = false) => {
      const element = sheet.current;
      if (!element) return;
      const target = offsets[index] ?? 0;
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      const changed = index !== at.current;
      at.current = index;
      const finish = () => {
        settling.current = null;
        clearTimeout(timer);
        element.removeEventListener("transitionend", onEnd);
        element.style.transition = "none";
        rest(element);
        // The class's own transition comes back once the new height and offset have applied, so neither animates.
        void element.offsetHeight;
        element.style.transition = "";
      };
      const onEnd = (event: TransitionEvent) => {
        if (event.target === element && event.propertyName === "translate") finish();
      };
      const duration = reduced ? 0 : settleMs;
      const timer = setTimeout(finish, duration + 50);
      element.addEventListener("transitionend", onEnd);
      settling.current = () => {
        clearTimeout(timer);
        element.removeEventListener("transitionend", onEnd);
      };
      element.style.transition = `translate ${duration}ms ${settleEasing}`;
      element.style.setProperty("--sheet-drag", `${target}px`);
      if (reduced) finish();
      if (changed || moved) snapHaptic();
      if (changed) {
        const detent = latest.current.detents[index];
        if (detent) latest.current.onDetentChange?.(detent);
      }
    },
    [rest, snapHaptic],
  );

  const end = useCallback(() => {
    const released = drag.current;
    drag.current = null;
    const element = sheet.current;
    if (!released || !element) return;
    const moved = Math.abs(released.offset - released.startOffset) >= slopPx;
    const target = snapTarget({
      offsets: released.offsets,
      position: released.offset,
      velocity: releaseVelocity(released.samples),
    });
    if (target >= 0) {
      settle(target, released.offsets, moved);
      return;
    }
    if (moved) snapHaptic();
    // The exit animation slides on from where the finger let go. A sheet whose owner keeps it open springs back.
    element.style.willChange = "";
    latest.current.close();
    setTimeout(() => {
      if (element.isConnected && element.dataset.state === "open" && !drag.current) {
        settle(at.current, released.offsets);
      }
    }, 100);
  }, [settle, snapHaptic]);

  // snapTo moves an open sheet to a detent as if released there with no speed.
  const snapTo = useCallback(
    (detent: "tallest" | number) => {
      const element = sheet.current;
      if (!element || drag.current) return;
      const shown = begin(0, 0);
      drag.current = null;
      if (!shown) return;
      const index = detent === "tallest" ? shown.offsets.indexOf(0) : detent;
      settle(index, shown.offsets);
    },
    [begin, settle],
  );

  // The sheet mounts afresh each time it opens, at its default detent. A text field focused in it below its tallest
  // detent raises it, as iOS does, so the keyboard covers none of it.
  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (!element) return;
      const { detents, defaultDetent } = latest.current;
      at.current = Math.max(0, defaultDetent ? detents.indexOf(defaultDetent) : 0);
      sheet.current = element;
      rest(element);
      const onFocus = (event: FocusEvent) => {
        if (latest.current.detents.length > 1 && takesText(event.target)) snapTo("tallest");
      };
      element.addEventListener("focusin", onFocus);
      return () => {
        element.removeEventListener("focusin", onFocus);
        stopSettling();
        drag.current = null;
        if (sheet.current === element) sheet.current = null;
      };
    },
    [rest, snapTo, stopSettling],
  );

  const header = {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (!begin(event.clientY, event.timeStamp)) return;
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {}
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      move(event.clientY, event.timeStamp);
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      move(event.clientY, event.timeStamp);
      end();
    },
    onPointerCancel() {
      end();
    },
  };

  // The body drags the sheet when the gesture's first move is down with everything under the finger scrolled to the
  // top, or up while the sheet is below its tallest detent (it rises before its body scrolls, as on iOS) or has nothing
  // to scroll. Anything else, and sideways moves, scrolls as usual.
  const bodyRef = useCallback(
    (body: HTMLElement | null) => {
      if (!body) return;
      let start: { x: number; y: number; target: EventTarget | null } | null = null;
      let dragging = false;
      function onStart(event: TouchEvent) {
        const finger = event.touches[0];
        // One finger down while a drag is on: the drag's own touchend never reached the body (its target unmounted).
        if (dragging && event.touches.length === 1) onEnd();
        if (!latest.current.bodyDrag || !finger || event.touches.length !== 1 || dragging) {
          start = null;
          return;
        }
        if (event.target instanceof Element && event.target.closest("[data-sheet-no-drag]")) return;
        start = { x: finger.clientX, y: finger.clientY, target: event.target };
        // A non-passive touchmove holds every scroll for the main thread, so it listens only while a drag may start.
        body?.addEventListener("touchmove", onMove, { passive: false });
      }
      function onMove(event: TouchEvent) {
        const finger = event.touches[0];
        if (!finger || !body) return;
        if (!dragging) {
          if (!start) return;
          const dx = finger.clientX - start.x;
          const dy = finger.clientY - start.y;
          if (Math.hypot(dx, dy) < slopPx) return;
          const take =
            event.cancelable &&
            Math.abs(dy) > Math.abs(dx) &&
            (dy > 0 ? scrolledToTop(start.target, body) : !atTallest() || !scrolls(start.target, body));
          if (!take) {
            stop();
            return;
          }
          if (!begin(start.y, event.timeStamp)) return stop();
          dragging = true;
        }
        event.preventDefault();
        move(finger.clientY, event.timeStamp);
      }
      function onEnd() {
        const wasDragging = dragging;
        stop();
        if (wasDragging) end();
      }
      function stop() {
        start = null;
        dragging = false;
        body?.removeEventListener("touchmove", onMove);
      }
      // A settling sheet is moving, so a finger catches it whichever way it goes.
      function atTallest() {
        const element = sheet.current;
        if (settling.current) return false;
        if (!element || latest.current.detents.length < 2) return true;
        const { offsets } = measure(element);
        element.style.height = detentHeight[latest.current.detents[at.current] ?? "fit"];
        return offsets[at.current] === 0;
      }
      body.addEventListener("touchstart", onStart, { passive: true });
      body.addEventListener("touchend", onEnd);
      body.addEventListener("touchcancel", onEnd);
      return () => {
        stop();
        body.removeEventListener("touchstart", onStart);
        body.removeEventListener("touchend", onEnd);
        body.removeEventListener("touchcancel", onEnd);
      };
    },
    [begin, move, end, measure],
  );

  return { ref, bodyRef, header, snapTo };
}

// Every element from the finger's up to the body that can scroll vertically.
function scrollers(target: EventTarget | null, body: HTMLElement): HTMLElement[] {
  const found: HTMLElement[] = [];
  let node = target instanceof Element ? target : null;
  while (node && body.contains(node)) {
    if (node instanceof HTMLElement && node.scrollHeight > node.clientHeight + 1) {
      const { overflowY } = getComputedStyle(node);
      if (overflowY === "auto" || overflowY === "scroll") found.push(node);
    }
    if (node === body) break;
    node = node.parentElement;
  }
  return found;
}

function scrolledToTop(target: EventTarget | null, body: HTMLElement) {
  return scrollers(target, body).every((scroller) => scroller.scrollTop <= 0);
}

function scrolls(target: EventTarget | null, body: HTMLElement) {
  return scrollers(target, body).length > 0;
}

const notText = new Set(["button", "checkbox", "color", "file", "image", "radio", "range", "reset", "submit"]);

function takesText(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !notText.has(target.type);
  return target instanceof HTMLTextAreaElement || target.isContentEditable;
}

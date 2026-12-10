"use client";

import { type MouseEvent, type TouchEvent, useEffect, useRef } from "react";
import { useHaptics } from "./use-haptics.js";

export const LONG_PRESS_MS = 500;
// A finger that moves further than this is scrolling, not pressing.
const slop = 10;

// useLongPress returns the touch handlers that call onPress when a finger rests on the element for half a second.
// Lifting the finger after a long-press makes no click: what onPress opened is under the finger by then (a menu's
// item), and the link the finger rested on isn't followed. The browser's own long-press menu (Android's contextmenu)
// is swallowed too; a mouse's right click keeps the browser's menu. A press on selected text or in a text field is
// left to the browser, whose menu there copies and pastes. The press gives a short buzz where the browser can, as a
// native long-press does: Android's, unless HapticsProvider turns haptics off or motion is reduced. iOS has no haptic a
// timer can play.
export function useLongPress(onPress: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const pressed = useRef(false);
  const haptics = useHaptics();
  useEffect(() => () => clearTimeout(timer.current), []);

  function press() {
    clearTimeout(timer.current);
    pressed.current = true;
    haptics.play("selection");
    onPress();
  }

  function release() {
    clearTimeout(timer.current);
    origin.current = null;
  }

  function lift() {
    release();
    pressed.current = false;
  }

  // Cancelling touchend stops the click the browser would make from it.
  function cancelClickAfterPress(event: Event) {
    if (pressed.current) event.preventDefault();
  }

  return {
    onTouchStart(event: TouchEvent) {
      lift();
      const finger = event.touches[0];
      if (!finger || inTextField(event.target) || onSelectedText(finger.clientX, finger.clientY))
        return;
      origin.current = { x: finger.clientX, y: finger.clientY };
      timer.current = setTimeout(press, LONG_PRESS_MS);
      // The pressed node can leave the page while the finger rests (a reply's plain text gives way to its markdown),
      // and a detached node's touchend never reaches React: the node itself hears it.
      event.target.addEventListener("touchend", cancelClickAfterPress, { once: true });
    },
    onTouchMove(event: TouchEvent) {
      const finger = event.touches[0];
      const from = origin.current;
      if (finger && from && Math.hypot(finger.clientX - from.x, finger.clientY - from.y) > slop)
        release();
    },
    onTouchEnd: lift,
    onTouchCancel: lift,
    // Android fires its long-press as a contextmenu, which may beat the timer. Without a finger down it is a mouse's.
    onContextMenu(event: MouseEvent) {
      if (!origin.current) return;
      event.preventDefault();
      if (!pressed.current) press();
    },
  };
}

function inTextField(target: EventTarget): boolean {
  return target instanceof Element && target.closest("input, textarea, [contenteditable]") !== null;
}

function onSelectedText(x: number, y: number): boolean {
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed) return false;
  for (let i = 0; i < selection.rangeCount; i++) {
    for (const box of selection.getRangeAt(i).getClientRects())
      if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return true;
  }
  return false;
}

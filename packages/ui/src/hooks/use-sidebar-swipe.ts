"use client";

import * as React from "react";

// A swipe that starts this close to the left edge opens the sidebar.
//
// The browser's back gesture wins where the two overlap, and no page can keep the touch from it: WebKit exempts edge
// swipes from touch handlers (r255456, 2020: "edge swipes, which are not allowed to be blocked by touch events"), so
// neither preventDefault() on a non-passive touchstart nor touch-action stops Safari's, and Android's system back
// gesture is out of a page's reach. When the browser takes the touch, the page gets touchcancel or, as it leaves,
// pagehide: the swipe gives way and the sheet goes back to where the swipe found it (design#136).
const edgeWidth = 24;
// On iOS, a touch that starts in a strip at the left edge is the back swipe's whenever there's a page to go back to:
// in Safari, every other iOS browser (all WebKit) and the Home Screen app, which has had one since iOS 12.2. Safari
// takes it only after the page has seen it move, so a sheet that followed the finger peeked in behind Safari's back
// transition (design#182). There the opening zone starts past the strip, and the edge is Safari's alone. UIKit doesn't
// publish the strip's width (UIScreenEdgePanGestureRecognizer); developers measure about 20 pt.
const backSwipeStrip = 24;
// How far a finger moves before the gesture decides whether it is a sideways swipe or a scroll.
const slop = 10;
// A release faster than this (px/ms) settles the sheet in the swipe's direction, however far it got.
const flickSpeed = 0.4;

type Drag = {
  opening: boolean;
  startX: number;
  startY: number;
  x: number;
  at: number;
  speed: number;
  sideways: boolean;
};

// useSidebarSwipe lets a phone open the sidebar's sheet with a swipe from the left edge and close it with a swipe to
// the left, the sheet following the finger. It returns the ref for the sheet. The finger's offset goes in the CSS
// translate property, which the sheet's enter and exit animations (on transform) leave alone, so a released sheet
// slides on from where the finger let go.
export function useSidebarSwipe(
  enabled: boolean,
  open: boolean,
  setOpen: (open: boolean) => void,
): React.RefCallback<HTMLElement> {
  const sheet = React.useRef<HTMLElement | null>(null);
  const drag = React.useRef<Drag | null>(null);
  const isOpen = React.useRef(open);
  React.useEffect(() => {
    isOpen.current = open;
  }, [open]);

  // The sheet mounts after an opening swipe has begun, so it takes the finger's place as it appears.
  const ref = React.useCallback((element: HTMLElement | null) => {
    sheet.current = element;
    if (element && drag.current?.sideways) follow(element, drag.current);
  }, []);

  React.useEffect(() => {
    if (!enabled) return;
    function start(event: TouchEvent) {
      drag.current = null;
      const finger = event.touches[0];
      if (!finger || event.touches.length !== 1) return;
      const { clientX: x, clientY: y } = finger;
      const opening = !isOpen.current;
      if (opening ? !inOpeningZone(x) : !onSheet(event.target)) return;
      drag.current = { opening, startX: x, startY: y, x, at: event.timeStamp, speed: 0, sideways: false };
      // A non-passive touchmove holds every scroll for the main thread, so it listens only while a swipe may start.
      document.addEventListener("touchmove", move, { passive: false });
    }
    // A closing swipe starts on the sheet or its own overlay (rendered just before it), not in a dialog or sheet opened
    // from it, such as an action sheet, whose overlay looks the same.
    function onSheet(target: EventTarget | null) {
      const element = sheet.current;
      if (!element || !(target instanceof Node)) return false;
      return element.contains(target) || target === element.previousElementSibling;
    }
    function move(event: TouchEvent) {
      const current = drag.current;
      const finger = event.touches[0];
      if (!current || !finger) return;
      const { clientX: x, clientY: y } = finger;
      if (!current.sideways) {
        const dx = x - current.startX;
        const dy = y - current.startY;
        if (Math.hypot(dx, dy) < slop) return;
        const towardsSettled = current.opening ? dx > 0 : dx < 0;
        if (Math.abs(dx) <= Math.abs(dy) || !towardsSettled) {
          drag.current = null;
          document.removeEventListener("touchmove", move);
          return;
        }
        current.sideways = true;
        if (current.opening) setOpen(true);
      }
      event.preventDefault();
      current.speed = (x - current.x) / Math.max(1, event.timeStamp - current.at);
      current.x = x;
      current.at = event.timeStamp;
      if (sheet.current) follow(sheet.current, current);
    }
    function end(event: Event) {
      document.removeEventListener("touchmove", move);
      const released = drag.current;
      drag.current = null;
      if (!released?.sideways) return;
      const element = sheet.current;
      const width = element?.offsetWidth ?? 0;
      const shown = width + offset(released, width);
      const stays =
        event.type !== "touchend"
          ? !released.opening
          : Math.abs(released.speed) >= flickSpeed
            ? released.speed > 0
            : shown > width / 2;
      if (element) {
        element.style.transition = "";
        if (stays) element.style.translate = "";
      }
      setOpen(stays);
    }
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", end);
    window.addEventListener("pagehide", end);
    return () => {
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", end);
      window.removeEventListener("pagehide", end);
    };
  }, [enabled, setOpen]);

  return ref;
}

// inOpeningZone is whether an opening swipe may start x px from the left edge: from the edge itself, or just past iOS's
// back-swipe strip while iOS can go back.
function inOpeningZone(x: number): boolean {
  const from = iosCanGoBack() ? backSwipeStrip : 0;
  return x >= from && x <= from + edgeWidth;
}

// iosCanGoBack is whether iOS's back swipe can start: on iOS, with an entry behind this one in the tab (WebKit's
// canSwipeInDirection). history.length also counts entries ahead, such as the one useBackCloses steps back off as an
// overlay closes; the Navigation API (Safari 26.2 on) says how many of those are the page's own. It doesn't list
// another site's, so a page it puts first may still have one behind it.
function iosCanGoBack(): boolean {
  if (!onIOS()) return false;
  const navigation = "navigation" in window ? window.navigation : undefined;
  const index = navigation?.currentEntry?.index ?? -1;
  if (!navigation || index < 0) return history.length > 1;
  if (navigation.canGoBack) return true;
  const ahead = navigation.entries().length - 1 - index;
  return history.length - ahead > 1;
}

// iPadOS asks for desktop pages as a Mac, so a Mac's user agent with a touch screen is an iPad.
function onIOS(): boolean {
  const agent = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 0);
}

// offset is how far left of its open place the sheet sits under the finger: 0 open, -width hidden.
function offset(drag: Drag, width: number): number {
  const moved = drag.x - drag.startX;
  return Math.max(-width, Math.min(0, drag.opening ? moved - width : moved));
}

function follow(element: HTMLElement, drag: Drag) {
  element.style.transition = "none";
  element.style.translate = `${offset(drag, element.offsetWidth)}px`;
}

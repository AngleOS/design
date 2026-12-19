"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  carryOver,
  guardKey,
  guardStep,
  holdNavigations,
  isOverlayEntry,
  keepMarks,
  leavingLink,
  navigationsHeld,
  overlayDepth,
  overlayDepthKey,
  overlayIds,
  overlaysKey,
  pushEntry,
  releaseNavigations,
  stateObject,
} from "../lib/page-history.js";

type Overlay = { id: string; close: () => void; entered: boolean };

// The open overlays that back closes, in the order they opened.
const open: Overlay[] = [];
// A reload keeps history's entries, and the ids in them, but counts from 1 again.
const page = Math.random().toString(36).slice(2, 8);
let count = 0;
const nextId = (kind: string) => `${kind}-${page}-${++count}`;
let listening = false;
let settling: number | undefined;
// A step of ours back off our entries, under way, and what runs once it lands (null: nothing).
let stepping: (() => void) | null | undefined;
let following = false;
// Where the last history step left from, when the browser has the Navigation API to say.
let leftIndex: number | undefined;

/**
 * useBackCloses gives an open overlay a history entry of its own, the page's URL again, so the phone's back gesture,
 * iOS Safari's swipe and the browser's back button close it rather than leave the page. Sheet, Dialog, AlertDialog and
 * everything built on them (BottomSheet, ResponsiveDialog, the phone's Sidebar) call it; an overlay of an app's own,
 * such as a full-screen image viewer, can too. kind names it in the entry.
 *
 * An overlay opened over another stacks its entry on the other's: back closes the top one and leaves the one beneath
 * open. Closing one any other way (its close button, Escape, a swipe, a tap outside) steps back off its entry, out of
 * the router's sight, so opening and closing it leaves history as it was; one that opens as another closes takes over
 * the closed one's entry instead. A link followed from inside one first steps off the overlays' entries, so the next
 * page's entry takes their place. A navigation made as overlays close, such as a router.push() or router.replace() from
 * a dialog's button, waits until their entries are off and then goes on, so an app can navigate straight from an
 * overlay's action: the next page's entry takes the overlays' place (router.replace(): the page's own), and the step
 * never puts the page's URL back over it. While a step is due or under way the package holds every pushState, and every
 * replaceState to another URL, and replays them in order once it has landed; a replaceState of the state alone goes on
 * at once, unless one is already held. An entry a navigation still left behind, as one that came once the overlay had
 * gone without a step, is stepped over when back reaches it.
 */
export function useBackCloses(kind: string, isOpen: boolean, close: () => void) {
  const [id] = useState(() => nextId(kind));
  const latestClose = useRef(close);
  latestClose.current = close;
  useEffect(() => {
    listen();
    if (!isOpen) return;
    const overlay: Overlay = { id, close: () => latestClose.current(), entered: false };
    open.push(overlay);
    settle();
    return () => {
      open.splice(open.indexOf(overlay), 1);
      settle();
    };
  }, [id, isOpen]);
}

// The open and onOpenChange an overlay's Radix root gets: the caller's, or kept here when it leaves them to Radix, so
// that back can close it.
export function useOverlayOpen(
  kind: string,
  closeOnBack: boolean,
  {
    open,
    defaultOpen,
    onOpenChange,
  }: { open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void },
) {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen ?? false);
  const isOpen = open ?? uncontrolled;
  // An open it is given with no onOpenChange is one back could not close: it takes no entry.
  const closable = open === undefined || onOpenChange !== undefined;
  const setOpen = useCallback(
    (next: boolean) => {
      if (open === undefined) setUncontrolled(next);
      onOpenChange?.(next);
    },
    [open, onOpenChange],
  );
  useBackCloses(kind, closeOnBack && closable && isOpen, () => setOpen(false));
  return { open: isOpen, onOpenChange: setOpen };
}

function listen() {
  if (listening) return;
  listening = true;
  keepMarks();
  // Capturing, so a step of ours is stopped before the router's listener sees it.
  window.addEventListener("popstate", onPopState, true);
  document.addEventListener("click", onClick, true);
  if ("navigation" in window) {
    window.navigation.addEventListener("currententrychange", (event) => {
      leftIndex = event.from.index;
    });
  }
  // An entry of ours a reload left on top.
  settle();
}

// Waits a task, so that React's development-mode effect rerun, or an overlay opening as another closes, finds the
// entry still there instead of stacking a second one. A navigation made meanwhile waits too, for any step it takes.
function settle() {
  holdNavigations();
  window.clearTimeout(settling);
  settling = window.setTimeout(reconcile);
}

function reconcile() {
  settling = undefined;
  // A test's page can be torn down before the task comes.
  if (typeof window === "undefined" || stepping !== undefined) return;
  const state = window.history.state;
  const ids = overlayIds(state);
  for (const overlay of open) if (ids.includes(overlay.id)) overlay.entered = true;
  const entering = open.filter((overlay) => !overlay.entered);
  const closed = closedOnTop(state);
  // With a navigation held, every closed entry comes off, so that it lands on the page's own.
  const reuse = entering.length > 0 && closed > 0 && !navigationsHeld() ? 1 : 0;
  if (closed > reuse) {
    const href = window.location.href;
    stepOff(closed - reuse, () => carryOver(state, href));
    return;
  }
  // Before entering, so that an overlay opened with a navigation, as one whose URL marks it open, enters on its URL.
  releaseNavigations();
  entering.forEach((overlay, index) => enter(overlay, index < reuse));
}

// The entry copies the router's state, not the guard's mark: it is no guard.
function enter(overlay: Overlay, replace: boolean) {
  const { [guardKey]: _, ...state } = stateObject(window.history.state);
  const ids = overlayIds(state);
  const depth = isOverlayEntry(state) ? overlayDepth(state) : 0;
  if (replace) {
    const entry = { ...state, [overlaysKey]: [...ids.slice(0, -1), overlay.id] };
    window.history.replaceState(entry, "");
  } else {
    const entry = { ...state, [overlaysKey]: [...ids, overlay.id], [overlayDepthKey]: depth + 1 };
    pushEntry(entry);
  }
  overlay.entered = true;
}

// How many of the entries of ours that end at this one belong to overlays since closed.
function closedOnTop(state: unknown): number {
  if (!isOverlayEntry(state)) return 0;
  const ids = overlayIds(state);
  const depth = Math.min(overlayDepth(state), ids.length);
  let closed = 0;
  while (closed < depth && !open.some((overlay) => overlay.id === ids.at(-1 - closed))) closed++;
  return closed;
}

// Navigations wait until it has landed and the next reconcile finds nothing more to step off.
function stepOff(steps: number, then?: () => void) {
  holdNavigations();
  stepping = then ?? null;
  window.history.go(-steps);
}

function onPopState(event: PopStateEvent) {
  if (stepping !== undefined) {
    // The router never sees it: a navigation it has under way, from the click that closed the overlay, goes on.
    event.stopImmediatePropagation();
    const then = stepping;
    stepping = undefined;
    then?.();
    settle();
    return;
  }
  const ids = overlayIds(event.state);
  for (const overlay of [...open].reverse()) {
    if (overlay.entered && !ids.includes(overlay.id)) overlay.close();
  }
  // Onto an entry whose overlay has closed, which a navigation left under its own: on past it, so each back press
  // reaches a page. The router sees both steps, each to the same page, unless it never saw the first: the step off the
  // unsaved-changes guard, over an overlay closed with its guard on top.
  const closed = closedOnTop(event.state);
  if (closed > 0) {
    if (guardStep.underWay) stepOff(closed);
    else if (wentForward()) window.history.forward();
    else window.history.go(-closed);
    return;
  }
  settle();
}

function wentForward(): boolean {
  if (!("navigation" in window) || leftIndex === undefined) return false;
  const index = window.navigation.currentEntry?.index;
  return index !== undefined && leftIndex < index;
}

// Capturing on the document runs before the router's link handler, which then never sees the click until it comes
// again, once the overlays' entries are off.
function onClick(event: MouseEvent) {
  if (following || stepping !== undefined || !isOverlayEntry(window.history.state)) return;
  const link = leavingLink(event);
  if (!link) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  stepOff(overlayDepth(window.history.state), () => {
    following = true;
    link.click();
    following = false;
  });
}

"use client";

import { useEffect } from "react";

const leaveQuestion = "Leave this page? Your changes aren't saved.";
// Marks the history entry pushed over the page's own, so the back button lands on the page first.
const guardKey = "__unsavedChanges";

/**
 * Asks before a form with unsaved changes is left (angle-ai#4597): when the tab is closed or reloaded, an in-app link
 * is clicked, or the back button pressed. The browser's own dialog asks on unload; elsewhere a confirm(), which, unlike
 * a dialog of ours, can answer before the click or the history step goes ahead.
 *
 * The back button is caught by a guard entry, the page's URL again, pushed over the page's own while there are
 * changes. It never outlives them: saving, leaving through a link or closing the form steps back off it first, so
 * history holds the page once and each back press goes somewhere.
 *
 * Every form on a page with changes shares one guard and one question: it goes with the last of them.
 *
 * It returns leave, for a page that moves on by itself once its changes are saved or no longer matter, as after a
 * create or a delete: then runs once off the guard, so the next page's entry takes the page's own, not the guard's.
 */
export function useUnsavedChanges(dirty: boolean): (then: () => void) => void {
  useEffect(watchBack, []);
  useEffect(() => (dirty ? holdChanges() : undefined), [dirty]);
  return leave;
}

function leave(then: () => void) {
  if (onGuard()) stepOffGuard(then);
  else then();
}

const formsWithChanges = new Set<object>();
// The page's URL while its guard is up.
let guarded: string | undefined;
// A plain link that loads a page unloads this one too, so it isn't asked twice.
let answered = false;
let following = false;

// Returns what lets go of the form's changes once they are saved or the form closes.
function holdChanges() {
  const form = {};
  formsWithChanges.add(form);
  if (formsWithChanges.size === 1) {
    answered = false;
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", askOnLink, true);
    raiseGuard();
  }
  return () => {
    formsWithChanges.delete(form);
    if (formsWithChanges.size > 0) return;
    window.removeEventListener("beforeunload", warn);
    document.removeEventListener("click", askOnLink, true);
    if (onGuard()) stepOffGuard();
  };
}

// returnValue too: Chrome before 119 and older Safari ask only when it is set.
function warn(event: BeforeUnloadEvent) {
  if (answered) return;
  event.preventDefault();
  event.returnValue = "";
}

// Capturing on the document runs before next/link's handler, which then never sees the click. One the user lets go
// waits until the guard is off, then is clicked again, so the next page's entry replaces the guard's.
function askOnLink(event: MouseEvent) {
  if (following) return;
  const link = leavingLink(event);
  if (!link) return;
  answered = window.confirm(leaveQuestion);
  if (answered && !onGuard()) return;
  event.preventDefault();
  event.stopPropagation();
  if (!answered) return;
  stepOffGuard(() => {
    following = true;
    link.click();
    following = false;
  });
}

// A back step onto the page's own entry asks while there are changes. Capturing runs before the router's listener,
// which a step to stay never reaches.
function askOnBack(event: PopStateEvent) {
  if (leaving) {
    leaving = false;
    return;
  }
  if (steppingOff || isGuard(event.state)) return;
  if (window.location.href !== guarded) return;
  event.stopImmediatePropagation();
  if (formsWithChanges.size > 0 && !window.confirm(leaveQuestion)) {
    raiseGuard();
    return;
  }
  guarded = undefined;
  leaving = true;
  window.history.back();
}

let leaving = false;
let watching = 0;

// For as long as a form is there, not only while it has changes: a guard left under a later entry of the page, such as
// a #fragment's, is still stepped over.
function watchBack() {
  if (watching++ === 0) window.addEventListener("popstate", askOnBack, true);
  return () => {
    if (--watching === 0) window.removeEventListener("popstate", askOnBack, true);
  };
}

// It copies the router's state, which the router then reads on the guard entry as on the page's own.
function raiseGuard() {
  if (isGuard(window.history.state)) return;
  window.history.pushState({ ...window.history.state, [guardKey]: true }, "");
  guarded = window.location.href;
}

function isGuard(state: unknown): boolean {
  return typeof state === "object" && state !== null && guardKey in state;
}

function onGuard(): boolean {
  return isGuard(window.history.state) && window.location.href === guarded;
}

// What runs once the step off the guard is taken: a save and the form closing at once take it once.
let steppingOff: (() => void)[] | undefined;

// Back to the page's own entry, the same URL, without the router seeing the step; then() runs once it is there.
function stepOffGuard(then?: () => void) {
  if (steppingOff) {
    if (then) steppingOff.push(then);
    return;
  }
  guarded = undefined;
  steppingOff = then ? [then] : [];
  window.addEventListener(
    "popstate",
    (event) => {
      event.stopImmediatePropagation();
      const done = steppingOff ?? [];
      steppingOff = undefined;
      // Another form took changes while the step was under way.
      if (formsWithChanges.size > 0 && done.length === 0) raiseGuard();
      for (const next of done) next();
    },
    { capture: true, once: true },
  );
  window.history.back();
}

function leavingLink(event: MouseEvent): HTMLAnchorElement | undefined {
  if (event.defaultPrevented || event.button !== 0) return undefined;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return undefined;
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download")) return undefined;
  if (link.target && link.target !== "_self") return undefined;
  const to = new URL(link.href, window.location.href);
  const here = window.location;
  const leaves =
    to.origin === here.origin && (to.pathname !== here.pathname || to.search !== here.search);
  return leaves ? link : undefined;
}
